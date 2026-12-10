export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const Errors = {
  badRequest: (code: string, message: string, details?: unknown) => new AppError(400, code, message, details),
  unauthorized: (message = "Authentication required") => new AppError(401, "UNAUTHENTICATED", message),
  forbidden: (message = "Forbidden") => new AppError(403, "FORBIDDEN", message),
  /** Also used for resources owned by someone else: never reveal existence. */
  notFound: (what = "Resource") => new AppError(404, "NOT_FOUND", `${what} not found`),
  conflict: (code: string, message: string) => new AppError(409, code, message),
  tooLarge: (message: string) => new AppError(413, "FILE_TOO_LARGE", message),
  unsupported: (message: string) => new AppError(415, "UNSUPPORTED_FILE", message),
  upstream: (code: string, message: string) => new AppError(502, code, message),
};
