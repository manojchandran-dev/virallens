import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadEnv } from "../../src/config/env.js";
import { FakeEmbedder } from "../../src/modules/embeddings/embedder.js";
import { titleFromFilename, validatePdfUpload } from "../../src/modules/documents/fileValidation.js";
import { isEvidenceSufficient, toVectorLiteral, type RetrievedChunk } from "../../src/modules/retrieval/retrievalService.js";
import { LocalFileStorage } from "../../src/shared/storage.js";
import { simplePdf } from "../helpers/pdf.js";

const file = (over: Partial<{ originalname: string; mimetype: string; buffer: Buffer }> = {}) => {
  const buffer = over.buffer ?? simplePdf("hello world");
  return { originalname: "a.pdf", mimetype: "application/pdf", size: buffer.length, buffer, ...over };
};

describe("validatePdfUpload", () => {
  it("accepts a real pdf", () => expect(() => validatePdfUpload(file(), 1_000_000)).not.toThrow());
  it("rejects missing, empty, oversized", () => {
    expect(() => validatePdfUpload(undefined, 10)).toThrow(/required/i);
    expect(() => validatePdfUpload({ ...file(), size: 0, buffer: Buffer.alloc(0) }, 10)).toThrow(/empty/i);
    expect(() => validatePdfUpload(file(), 10)).toThrow(/limit/i);
  });
  it("rejects wrong extension, MIME type and magic bytes", () => {
    expect(() => validatePdfUpload(file({ originalname: "a.exe" }), 1e6)).toThrow(/\.pdf/);
    expect(() => validatePdfUpload(file({ mimetype: "text/plain" }), 1e6)).toThrow(/application\/pdf/);
    expect(() => validatePdfUpload(file({ buffer: Buffer.from("MZ not a pdf") }), 1e6)).toThrow(/valid PDF/);
  });
  it("derives a safe display title", () => {
    expect(titleFromFilename("..\\..\\evil/Quarterly Report.PDF")).toBe("Quarterly Report");
  });
});

describe("LocalFileStorage", () => {
  it("round-trips and deletes idempotently", async () => {
    const s = new LocalFileStorage(await mkdtemp(path.join(tmpdir(), "vl-")));
    await s.put("users/u1/a.pdf", Buffer.from("x"));
    expect((await s.get("users/u1/a.pdf")).toString()).toBe("x");
    await s.delete("users/u1/a.pdf");
    await expect(s.delete("users/u1/a.pdf")).resolves.toBeUndefined();
  });
  it("blocks path traversal", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "vl-"));
    const s = new LocalFileStorage(root);
    for (const key of ["../x.pdf", "users/../../x.pdf", "/etc/passwd", "a/..\\b", "C:/x.pdf"]) {
      await expect(s.get(key)).rejects.toThrow(/Invalid storage key/);
    }
    await expect(readFile(path.join(root, "..", "x.pdf"))).rejects.toBeTruthy();
  });
});

describe("retrieval helpers", () => {
  const chunk = (similarity: number, keywordMatch = false): RetrievedChunk => ({
    chunkId: "c", documentId: "d", documentName: "n", versionNumber: 1, pageNumber: 1, chunkIndex: 0,
    content: "x", similarity, keywordMatch, score: 0.1,
  });
  it("evidence gate", () => {
    expect(isEvidenceSufficient([], 0.25)).toBe(false);
    expect(isEvidenceSufficient([chunk(0.1)], 0.25)).toBe(false);
    expect(isEvidenceSufficient([chunk(0.3)], 0.25)).toBe(true);
    expect(isEvidenceSufficient([chunk(0.05, true)], 0.25)).toBe(true);
  });
  it("vector literal", () => expect(toVectorLiteral([1, 0.5])).toBe("[1,0.5]"));
});

describe("FakeEmbedder", () => {
  it("is deterministic, normalised and rewards word overlap", async () => {
    const e = new FakeEmbedder(1024);
    const [a, b, c] = await e.embedDocuments(["refund policy for orders", "orders refund policy", "quantum chromodynamics"]);
    const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i]!, 0);
    expect(dot(a!, a!)).toBeCloseTo(1, 5);
    expect(dot(a!, b!)).toBeGreaterThan(0.8);
    expect(dot(a!, c!)).toBeLessThan(0.1);
  });
});

describe("loadEnv", () => {
  const base = { DATABASE_URL: "postgresql://u:p@h/db" };
  it("requires API keys in live mode", () => {
    expect(() => loadEnv({ ...base })).toThrow(/ANTHROPIC_API_KEY/);
  });
  it("refuses fake AI in production", () => {
    expect(() => loadEnv({ ...base, AI_PROVIDER: "fake", NODE_ENV: "production" })).toThrow(/not allowed in production/);
  });
  it("accepts fake AI in development and defaults cookie security from NODE_ENV", () => {
    const env = loadEnv({ ...base, AI_PROVIDER: "fake" });
    expect(env.COOKIE_SECURE).toBe(false);
    expect(loadEnv({ ...base, AI_PROVIDER: "fake", NODE_ENV: "test" }).PORT).toBe(4000);
  });
});
