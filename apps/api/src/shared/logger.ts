import { pino, type Logger } from "pino";

/**
 * Structured logger. Never log document text, prompts, passwords or tokens:
 * log ids, counts and error codes only. Redaction below is a safety net.
 */
export function createLogger(level: string, pretty = false): Logger {
  return pino({
    level,
    redact: {
      paths: [
        "req.headers.cookie",
        "req.headers.authorization",
        "res.headers['set-cookie']",
        "*.password",
        "*.passwordHash",
        "*.token",
        "*.content",
        "*.question",
      ],
      censor: "[redacted]",
    },
    ...(pretty ? { transport: { target: "pino-pretty", options: { colorize: true } } } : {}),
  });
}

export type { Logger };
