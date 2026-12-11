import { Router, type Response } from "express";
import rateLimit from "express-rate-limit";
import {
  changePasswordBody,
  createConversationBody,
  listDocumentsQuery,
  loginBody,
  paginationQuery,
  registerBody,
  sendMessageBody,
  uuid,
} from "@virallens/contracts";
import { z } from "zod";
import type { Container } from "../container.js";
import { toUserDto } from "../modules/auth/authService.js";
import { SESSION_COOKIE, asyncHandler, parse, requireAuth, upload, userId } from "./middleware.js";

export function buildRoutes(c: Container): Router {
  const r = Router();
  const auth = requireAuth(c.auth);
  const idParam = (v: unknown) => parse(uuid, v);

  const limiter = (windowMs: number, limit: number) =>
    rateLimit({
      windowMs,
      limit,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      skip: () => c.env.NODE_ENV === "test",
      handler: (_req, res) => {
        res.status(429).json({ error: { code: "RATE_LIMITED", message: "Too many requests, slow down." } });
      },
    });
  const authLimiter = limiter(15 * 60_000, 30);
  const chatLimiter = limiter(60_000, 20);
  const uploadLimiter = limiter(60_000, 120); // a 50-file bulk upload must fit in one minute

  const setSession = (res: Response, token: string) =>
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: c.env.COOKIE_SECURE,
      sameSite: "lax",
      path: "/",
      maxAge: c.env.SESSION_TTL_HOURS * 3_600_000,
    });

  // ---- health
  r.get("/health", asyncHandler(async (_req, res) => {
    const dbOk = await c.db.ping();
    res.status(dbOk ? 200 : 503).json({ data: { status: dbOk ? "ok" : "degraded", db: dbOk } });
  }));

  // ---- auth
  r.post("/auth/register", authLimiter, asyncHandler(async (req, res) => {
    const { user, token } = await c.auth.register(parse(registerBody, req.body));
    setSession(res, token).status(201).json({ data: toUserDto(user) });
  }));
  r.post("/auth/login", authLimiter, asyncHandler(async (req, res) => {
    const body = parse(loginBody, req.body);
    const { user, token } = await c.auth.login(body.email, body.password);
    setSession(res, token).json({ data: toUserDto(user) });
  }));
  r.post("/auth/logout", asyncHandler(async (req, res) => {
    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    if (token) await c.auth.logout(token);
    res.clearCookie(SESSION_COOKIE, { path: "/" }).status(204).end();
  }));
  r.get("/auth/me", auth, (req, res) => {
    res.json({ data: toUserDto(req.user!) });
  });
  r.post("/auth/change-password", auth, authLimiter, asyncHandler(async (req, res) => {
    const body = parse(changePasswordBody, req.body);
    await c.auth.changePassword(userId(req), body.currentPassword, body.newPassword);
    res.clearCookie(SESSION_COOKIE, { path: "/" }).status(204).end(); // every session is revoked, this one included
  }));

  // ---- documents
  const docs = Router();
  docs.use(auth);
  docs.get("/stats", asyncHandler(async (req, res) => {
    res.json({ data: await c.documents.stats(userId(req)) });
  }));
  docs.get("/", asyncHandler(async (req, res) => {
    res.json(await c.documents.list(userId(req), parse(listDocumentsQuery, req.query)));
  }));
  docs.post("/", uploadLimiter, upload(c.maxUploadBytes).single("file"), asyncHandler(async (req, res) => {
    res.status(202).json({ data: await c.documents.upload(userId(req), req.file) });
  }));
  docs.get("/:id", asyncHandler(async (req, res) => {
    res.json({ data: await c.documents.get(userId(req), idParam(req.params.id)) });
  }));
  docs.delete("/:id", asyncHandler(async (req, res) => {
    await c.documents.requestDelete(userId(req), idParam(req.params.id));
    res.status(202).end();
  }));
  docs.post("/:id/versions", uploadLimiter, upload(c.maxUploadBytes).single("file"), asyncHandler(async (req, res) => {
    res.status(202).json({ data: await c.documents.addVersion(userId(req), idParam(req.params.id), req.file) });
  }));
  docs.post("/:id/versions/:versionId/retry", asyncHandler(async (req, res) => {
    await c.documents.retryVersion(userId(req), idParam(req.params.id), idParam(req.params.versionId));
    res.status(202).end();
  }));
  docs.get("/:id/file", asyncHandler(async (req, res) => {
    const version = parse(z.coerce.number().int().min(1).optional(), req.query.version);
    const file = await c.documents.openFile(userId(req), idParam(req.params.id), version);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", String(file.size));
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(file.filename)}`);
    res.setHeader("Cache-Control", "private, no-store");
    file.stream.on("error", () => res.destroy());
    file.stream.pipe(res);
  }));
  r.use("/documents", docs);

  // ---- conversations
  const convs = Router();
  convs.use(auth);
  convs.get("/", asyncHandler(async (req, res) => {
    res.json(await c.conversations.list(userId(req), parse(paginationQuery, req.query)));
  }));
  convs.post("/", asyncHandler(async (req, res) => {
    res.status(201).json({ data: await c.conversations.create(userId(req), parse(createConversationBody, req.body)) });
  }));
  convs.get("/:id", asyncHandler(async (req, res) => {
    res.json({ data: await c.conversations.get(userId(req), idParam(req.params.id)) });
  }));
  convs.delete("/:id", asyncHandler(async (req, res) => {
    await c.conversations.remove(userId(req), idParam(req.params.id));
    res.status(204).end();
  }));
  convs.post("/:id/messages", chatLimiter, asyncHandler(async (req, res) => {
    const body = parse(sendMessageBody, req.body);
    res.status(201).json({ data: await c.conversations.ask(userId(req), idParam(req.params.id), body.content) });
  }));
  r.use("/conversations", convs);

  return r;
}
