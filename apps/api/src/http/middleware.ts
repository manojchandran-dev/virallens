import { randomUUID } from "node:crypto";
import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from "express";
import multer from "multer";
import { ZodError, type ZodType } from "zod";
import type { AuthService, AuthUser } from "../modules/auth/authService.js";
import { AppError, Errors } from "../shared/errors.js";
import type { Logger } from "../shared/logger.js";

declare module "express-serve-static-core" {
  interface Request {
    id: string;
    user?: AuthUser;
    sessionToken?: string;
  }
}

export const SESSION_COOKIE = "vl_session";

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;
export const asyncHandler =
  (fn: AsyncHandler): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.header("x-request-id");
  req.id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  res.setHeader("x-request-id", req.id);
  next();
};

/** Parses with Zod; throws a 400 VALIDATION_ERROR on failure. */
/** PostgreSQL text cannot hold NUL (U+0000); it would surface as a 500 deep in a query, so refuse it at the edge. */
function hasNul(v: unknown, depth = 0): boolean {
  if (typeof v === "string") return v.includes("\u0000");
  if (depth > 6 || v === null || typeof v !== "object") return false;
  return Object.values(v as Record<string, unknown>).some((x) => hasNul(x, depth + 1));
}

export function parse<T>(schema: ZodType<T>, data: unknown): T {
  if (hasNul(data)) throw Errors.badRequest("VALIDATION_ERROR", "Request contains invalid characters");
  const result = schema.safeParse(data);
  if (!result.success) {
    throw Errors.badRequest(
      "VALIDATION_ERROR",
      "Request validation failed",
      result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  return result.data;
}

export const requireAuth = (auth: AuthService): RequestHandler =>
  asyncHandler(async (req, _res, next) => {
    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    const user = token ? await auth.authenticate(token) : null;
    if (!user || !token) throw Errors.unauthorized();
    req.user = user;
    req.sessionToken = token;
    next();
  });

/** CSRF defence in depth (SameSite=Lax cookies are the first layer): browsers always send Origin on unsafe requests. */
export const originCheck =
  (allowedOrigin: string): RequestHandler =>
  (req, _res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const origin = req.header("origin");
    if (origin && origin !== allowedOrigin) return next(Errors.forbidden("Origin not allowed"));
    next();
  };

export const userId = (req: Request): string => {
  if (!req.user) throw Errors.unauthorized();
  return req.user.id;
};

export const upload = (maxBytes: number) => multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files: 1, fields: 5 } });

export const notFoundHandler: RequestHandler = (_req, _res, next) => next(Errors.notFound("Route"));

export const errorHandler =
  (logger: Logger): ErrorRequestHandler =>
  (err, req, res, _next) => {
    let status = 500;
    let code = "INTERNAL_ERROR";
    let message = "Something went wrong";
    let details: unknown;

    if (err instanceof AppError) {
      ({ status, code, message, details } = { status: err.status, code: err.code, message: err.message, details: err.details });
    } else if (err instanceof ZodError) {
      status = 400;
      code = "VALIDATION_ERROR";
      message = "Request validation failed";
    } else if (err instanceof multer.MulterError) {
      status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      code = err.code === "LIMIT_FILE_SIZE" ? "FILE_TOO_LARGE" : "UPLOAD_ERROR";
      message = err.code === "LIMIT_FILE_SIZE" ? "File exceeds the size limit" : "Invalid upload";
    } else if ((err as { type?: string }).type === "entity.parse.failed") {
      status = 400;
      code = "INVALID_JSON";
      message = "Malformed JSON body";
    }

    if (status >= 500) {
      logger.error({ requestId: req.id, err: err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : "unknown" }, "unhandled error");
    }
    res.status(status).json({ error: { code, message, requestId: req.id, ...(details ? { details } : {}) } });
  };
