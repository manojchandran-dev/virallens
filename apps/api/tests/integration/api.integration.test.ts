import { readdir } from "node:fs/promises";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createHarness, dbConfigured, registerUser, type Harness } from "../helpers/harness.js";
import { simplePdf } from "../helpers/pdf.js";

const d = dbConfigured ? describe : describe.skip;

d("API integration (real PostgreSQL + pgvector, fake AI providers)", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(async () => h.close());
  beforeEach(async () => h.reset());

  type Agent = Awaited<ReturnType<typeof registerUser>>["agent"];

  const upload = async (agent: Agent, name: string, ...pages: string[]) => {
    const res = await agent.post("/api/v1/documents").attach("file", simplePdf(...pages), { filename: name, contentType: "application/pdf" });
    expect(res.status).toBe(202);
    await h.drain();
    return res.body.data.id as string;
  };
  const ask = async (agent: Agent, docIds: string[], question: string) => {
    const conv = await agent.post("/api/v1/conversations").send({ documentIds: docIds });
    expect(conv.status).toBe(201);
    const res = await agent.post(`/api/v1/conversations/${conv.body.data.id}/messages`).send({ content: question });
    expect(res.status).toBe(201);
    return { conversationId: conv.body.data.id as string, ...res.body.data };
  };

  describe("authentication", () => {
    it("registers, reads /me, logs out and rejects afterwards", async () => {
      const { agent, email } = await registerUser(h.app);
      expect((await agent.get("/api/v1/auth/me")).body.data.email).toBe(email);
      expect((await agent.post("/api/v1/auth/logout")).status).toBe(204);
      expect((await agent.get("/api/v1/auth/me")).status).toBe(401);
    });
    it("rejects bad credentials and duplicate emails with safe errors", async () => {
      const { email } = await registerUser(h.app);
      const bad = await request(h.app).post("/api/v1/auth/login").send({ email, password: "wrong-password-1" });
      expect(bad.status).toBe(401);
      expect(bad.body.error.code).toBe("INVALID_CREDENTIALS");
      const dup = await request(h.app).post("/api/v1/auth/register").send({ email, name: "x", password: "another-long-password" });
      expect(dup.status).toBe(409);
    });
    it("sets an HTTP-only cookie and stores only a hash of the session token", async () => {
      const res = await request(h.app).post("/api/v1/auth/register").send({ email: "c@example.com", name: "c", password: "correct-horse-battery" });
      const cookie = String(res.headers["set-cookie"]);
      expect(cookie).toMatch(/HttpOnly/i);
      const token = /vl_session=([^;]+)/.exec(cookie)![1]!;
      const sessions = await h.admin.session.findMany();
      expect(sessions.every((s) => s.tokenHash !== token)).toBe(true);
    });
    it("requires auth on protected routes", async () => {
      for (const p of ["/documents", "/conversations", "/documents/stats"]) expect((await request(h.app).get(`/api/v1${p}`)).status).toBe(401);
    });
    it("hashes passwords with argon2id", async () => {
      await registerUser(h.app);
      const u = await h.admin.user.findFirstOrThrow();
      expect(u.passwordHash.startsWith("$argon2id$")).toBe(true);
    });
  });

  describe("upload and processing", () => {
    it("processes a PDF to READY with page-aware chunks and embeddings", async () => {
      const { agent } = await registerUser(h.app);
      const id = await upload(agent, "report.pdf", "Revenue grew strongly in 2024.", "Page two discusses headcount.");
      const doc = (await agent.get(`/api/v1/documents/${id}`)).body.data;
      expect(doc.status).toBe("READY");
      expect(doc.versions[0]).toMatchObject({ versionNumber: 1, status: "READY", pageCount: 2 });
      const rows = await h.admin.$queryRaw<Array<{ pageNumber: number; has: boolean }>>`
        SELECT "pageNumber", ("embedding" IS NOT NULL) AS has FROM "DocumentChunk" ORDER BY "chunkIndex"`;
      expect(rows.map((r) => r.pageNumber)).toEqual([1, 2]);
      expect(rows.every((r) => r.has)).toBe(true);
    });
    it("rejects invalid uploads", async () => {
      const { agent } = await registerUser(h.app);
      const bad = await agent.post("/api/v1/documents").attach("file", Buffer.from("hello"), { filename: "a.pdf", contentType: "application/pdf" });
      expect(bad.status).toBe(415);
      const none = await agent.post("/api/v1/documents");
      expect(none.status).toBe(400);
    });
    it("marks unreadable PDFs FAILED, never searchable, and allows retry", async () => {
      const { agent } = await registerUser(h.app);
      const garbage = Buffer.from("%PDF-1.4\nthis is not really a pdf");
      const res = await agent.post("/api/v1/documents").attach("file", garbage, { filename: "bad.pdf", contentType: "application/pdf" });
      await h.drain();
      const doc = (await agent.get(`/api/v1/documents/${res.body.data.id}`)).body.data;
      expect(doc.status).toBe("FAILED");
      expect(doc.versions[0].errorCode).toBe("PDF_PARSE_FAILED");
      expect(await h.admin.documentChunk.count()).toBe(0);
      const conv = await agent.post("/api/v1/conversations").send({ documentIds: [doc.id] });
      expect(conv.status).toBe(400); // not READY => cannot be chatted with
      const retry = await agent.post(`/api/v1/documents/${doc.id}/versions/${doc.versions[0].id}/retry`);
      expect(retry.status).toBe(202);
    });
    it("does not process the same version twice", async () => {
      const { agent } = await registerUser(h.app);
      await upload(agent, "a.pdf", "Only once please.");
      const jobs = await h.admin.job.findMany({ where: { type: "process_version" } });
      expect(jobs).toHaveLength(1);
    });
    it("lists with pagination and stats", async () => {
      const { agent } = await registerUser(h.app);
      for (const n of ["a", "b", "c"]) await upload(agent, `${n}.pdf`, `Document ${n} content here.`);
      const page = await agent.get("/api/v1/documents?page=1&pageSize=2");
      expect(page.body.data).toHaveLength(2);
      expect(page.body.pagination).toMatchObject({ total: 3, totalPages: 2 });
      const stats = (await agent.get("/api/v1/documents/stats")).body.data;
      expect(stats).toMatchObject({ total: 3, ready: 3, processing: 0, failed: 0 });
    });
  });

  describe("chat with grounded answers", () => {
    it("answers with a citation containing document name, version and page", async () => {
      const { agent } = await registerUser(h.app);
      const id = await upload(agent, "handbook.pdf", "Welcome to the company.", "The refund policy allows returns within 30 days.");
      const r = await ask(agent, [id], "What is the refund policy?");
      expect(r.assistantMessage.answerable).toBe(true);
      expect(r.assistantMessage.citations[0]).toMatchObject({ documentId: id, documentName: "handbook", versionNumber: 1, page: 2 });
    });
    it("says it cannot find unrelated information and cites nothing", async () => {
      const { agent } = await registerUser(h.app);
      const id = await upload(agent, "handbook.pdf", "The refund policy allows returns within 30 days.");
      const r = await ask(agent, [id], "xylophone quantum zebra");
      expect(r.assistantMessage.answerable).toBe(false);
      expect(r.assistantMessage.citations).toEqual([]);
    });
    it("persists history", async () => {
      const { agent } = await registerUser(h.app);
      const id = await upload(agent, "h.pdf", "Shipping takes five days.");
      const r = await ask(agent, [id], "How long does shipping take?");
      const conv = (await agent.get(`/api/v1/conversations/${r.conversationId}`)).body.data;
      expect(conv.messages.map((m: { role: string }) => m.role)).toEqual(["USER", "ASSISTANT"]);
      const list = await agent.get("/api/v1/conversations");
      expect(list.body.pagination.total).toBe(1);
    });
  });

  describe("tenant isolation", () => {
    it("blocks every cross-user access path", async () => {
      const a = await registerUser(h.app, "alice");
      const b = await registerUser(h.app, "bob");
      const docId = await upload(a.agent, "secret.pdf", "The launch codename is Bluebird.");
      const mine = await ask(a.agent, [docId], "What is the launch codename?");

      expect((await b.agent.get(`/api/v1/documents/${docId}`)).status).toBe(404);
      expect((await b.agent.get(`/api/v1/documents/${docId}/file`)).status).toBe(404);
      expect((await b.agent.post(`/api/v1/documents/${docId}/versions`).attach("file", simplePdf("x y z content"), { filename: "n.pdf", contentType: "application/pdf" })).status).toBe(404);
      expect((await b.agent.get("/api/v1/documents")).body.data).toHaveLength(0);
      expect((await b.agent.post("/api/v1/conversations").send({ documentIds: [docId] })).status).toBe(400);
      expect((await b.agent.get(`/api/v1/conversations/${mine.conversationId}`)).status).toBe(404);
      expect((await b.agent.post(`/api/v1/conversations/${mine.conversationId}/messages`).send({ content: "launch codename?" })).status).toBe(404);

      // Bob's own chat over his own docs never surfaces Alice's content.
      const bobDoc = await upload(b.agent, "bobs.pdf", "Bob writes about gardening and tomatoes.");
      const r = await ask(b.agent, [bobDoc], "What is the launch codename Bluebird?");
      expect(JSON.stringify(r.assistantMessage)).not.toMatch(/Bluebird launch codename is/i);
      for (const c of r.assistantMessage.citations) expect(c.documentId).toBe(bobDoc);

      // Bob deleting Alice's document id is a silent no-op.
      await b.agent.delete(`/api/v1/documents/${docId}`);
      await h.drain();
      expect((await a.agent.get(`/api/v1/documents/${docId}`)).body.data.status).toBe("READY");
    });

    it("is enforced by PostgreSQL RLS even when the application forgets to filter", async () => {
      const a = await registerUser(h.app, "alice");
      const b = await registerUser(h.app, "bob");
      await upload(a.agent, "a.pdf", "Alice private text content.");
      const prisma = h.container.db.prisma; // connected as app_user
      expect(await prisma.document.count()).toBe(0); // no tenant context => fail closed
      expect(await prisma.documentChunk.count()).toBe(0);
      const asBob = await h.container.db.withTenant(b.id, async (tx) => ({
        docs: await tx.document.count(), // deliberately no userId filter
        chunks: await tx.documentChunk.count(),
        msgs: await tx.message.count(),
      }));
      expect(asBob).toEqual({ docs: 0, chunks: 0, msgs: 0 });
      const asAlice = await h.container.db.withTenant(a.id, (tx) => tx.document.count());
      expect(asAlice).toBe(1);
      await expect(
        h.container.db.withTenant(b.id, (tx) => tx.$executeRaw`UPDATE "Document" SET "title" = 'pwned'`),
      ).resolves.toBe(0);
    });
  });

  describe("document versioning", () => {
    it("atomically switches to the new version and old content is never returned", async () => {
      const { agent } = await registerUser(h.app);
      const id = await upload(agent, "policy.pdf", "The mascot is an elephant named Dumbo.");
      expect((await ask(agent, [id], "Which animal is the mascot?")).assistantMessage.answerable).toBe(true);

      const up = await agent.post(`/api/v1/documents/${id}/versions`).attach("file", simplePdf("The mascot is a giraffe named Gerald."), { filename: "policy-v2.pdf", contentType: "application/pdf" });
      expect(up.status).toBe(202);
      // While v2 is processing, v1 keeps serving and v2 is not retrievable.
      const during = await ask(agent, [id], "Which animal is the mascot?");
      expect(during.assistantMessage.content).toMatch(/elephant/i);
      expect(during.assistantMessage.citations[0].versionNumber).toBe(1);

      await h.drain();
      const doc = (await agent.get(`/api/v1/documents/${id}`)).body.data;
      expect(doc.versions.map((v: { versionNumber: number; status: string }) => [v.versionNumber, v.status])).toEqual([[2, "READY"], [1, "SUPERSEDED"]]);

      const after = await ask(agent, [id], "Which animal is the mascot?");
      expect(after.assistantMessage.content).toMatch(/giraffe/i);
      expect(after.assistantMessage.content).not.toMatch(/elephant/i);
      expect(after.assistantMessage.citations[0].versionNumber).toBe(2);
      expect(await h.admin.documentChunk.count({ where: { version: { versionNumber: 1 } } })).toBe(0);
      expect(await h.admin.documentVersion.count({ where: { documentId: id } })).toBe(2); // audit trail kept
    });

    it("a failed replacement leaves the working version untouched", async () => {
      const { agent } = await registerUser(h.app);
      const id = await upload(agent, "policy.pdf", "The mascot is an elephant named Dumbo.");
      await agent.post(`/api/v1/documents/${id}/versions`).attach("file", Buffer.from("%PDF-1.4\nbroken"), { filename: "v2.pdf", contentType: "application/pdf" });
      await h.drain();
      const doc = (await agent.get(`/api/v1/documents/${id}`)).body.data;
      expect(doc.status).toBe("READY");
      expect(doc.pendingVersion).toMatchObject({ versionNumber: 2, status: "FAILED" });
      const r = await ask(agent, [id], "Which animal is the mascot?");
      expect(r.assistantMessage.content).toMatch(/elephant/i);
      expect(r.assistantMessage.citations[0].versionNumber).toBe(1);
    });

    it("rejects a second upload while one is processing", async () => {
      const { agent } = await registerUser(h.app);
      const id = await upload(agent, "p.pdf", "Version one content text.");
      const f = { filename: "n.pdf", contentType: "application/pdf" };
      expect((await agent.post(`/api/v1/documents/${id}/versions`).attach("file", simplePdf("second version text"), f)).status).toBe(202);
      expect((await agent.post(`/api/v1/documents/${id}/versions`).attach("file", simplePdf("third version text"), f)).status).toBe(409);
    });
  });

  describe("deletion", () => {
    it("removes file, chunks, versions and redacts chat citations; is idempotent", async () => {
      const { agent } = await registerUser(h.app);
      const id = await upload(agent, "gone.pdf", "Ephemeral confidential sentence about pelicans.");
      const r = await ask(agent, [id], "What is said about pelicans?");
      const root = (h.container.env.STORAGE_LOCAL_DIR);
      const filesBefore = await readdir(path.join(root, "users"), { recursive: true });
      expect(filesBefore.some((f) => String(f).endsWith(".pdf"))).toBe(true);

      expect((await agent.delete(`/api/v1/documents/${id}`)).status).toBe(202);
      // hidden immediately, before the purge job runs
      expect((await agent.get(`/api/v1/documents/${id}`)).status).toBe(404);
      expect((await agent.get("/api/v1/documents")).body.data).toHaveLength(0);
      expect((await agent.post(`/api/v1/conversations/${r.conversationId}/messages`).send({ content: "pelicans?" })).status).toBeGreaterThanOrEqual(400);

      await h.drain();
      expect(await h.admin.document.count()).toBe(0);
      expect(await h.admin.documentVersion.count()).toBe(0);
      expect(await h.admin.documentChunk.count()).toBe(0);
      const filesAfter = (await readdir(path.join(root, "users"), { recursive: true })).filter((f) => String(f).endsWith(".pdf"));
      expect(filesAfter).toHaveLength(0);

      const conv = (await agent.get(`/api/v1/conversations/${r.conversationId}`)).body.data;
      const cit = conv.messages.find((m: { role: string }) => m.role === "ASSISTANT").citations[0];
      expect(cit).toMatchObject({ available: false, snippet: "" });

      expect((await agent.delete(`/api/v1/documents/${id}`)).status).toBe(202); // repeat: still fine
      await h.drain();
    });
  });
});
