import { z } from "zod";

const bool = z
  .enum(["true", "false"])
  .transform((v) => v === "true");

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().default(4000),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),

    /** Connection for the restricted `app_user` role (RLS is enforced for it). */
    DATABASE_URL: z.string().min(1),
    WEB_ORIGIN: z.string().url().default("http://localhost:3000"),

    COOKIE_SECURE: bool.optional(),
    SESSION_TTL_HOURS: z.coerce.number().int().min(1).default(24 * 7),

    STORAGE_DRIVER: z.enum(["local"]).default("local"),
    STORAGE_LOCAL_DIR: z.string().default("./storage"),
    MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(100).default(50),

    /** "live" = Voyage + Anthropic; "gemini" = Google Gemini (free tier available); "fake" uses deterministic offline stand-ins (never in production). */
    AI_PROVIDER: z.enum(["live", "gemini", "fake"]).default("live"),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_CHAT_MODEL: z.string().default("gemini-3.5-flash-lite"),
    GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
    ANTHROPIC_API_KEY: z.string().optional(),
    ANTHROPIC_MODEL: z.string().default("claude-sonnet-5-5"),
    ANTHROPIC_MAX_TOKENS: z.coerce.number().int().default(1500),
    VOYAGE_API_KEY: z.string().optional(),
    VOYAGE_MODEL: z.string().default("voyage-3.5"),
    EMBEDDING_DIMENSIONS: z.literal(1024).default(1024),

    RETRIEVAL_TOP_K: z.coerce.number().int().min(1).max(30).default(8),
    RETRIEVAL_MIN_SIMILARITY: z.coerce.number().min(0).max(1).default(0.25),
    CHUNK_MAX_TOKENS: z.coerce.number().int().default(400),
    CHUNK_OVERLAP_TOKENS: z.coerce.number().int().default(50),

    WORKER_ENABLED: bool.default(true),
    WORKER_POLL_MS: z.coerce.number().int().default(1000),
  })
  .superRefine((env, ctx) => {
    if (env.AI_PROVIDER === "live") {
      if (!env.ANTHROPIC_API_KEY) ctx.addIssue({ code: "custom", path: ["ANTHROPIC_API_KEY"], message: "required when AI_PROVIDER=live" });
      if (!env.VOYAGE_API_KEY) ctx.addIssue({ code: "custom", path: ["VOYAGE_API_KEY"], message: "required when AI_PROVIDER=live" });
    }
    if (env.AI_PROVIDER === "gemini" && !env.GEMINI_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["GEMINI_API_KEY"], message: "required when AI_PROVIDER=gemini" });
    }
    if (env.AI_PROVIDER === "fake" && env.NODE_ENV === "production") {
      ctx.addIssue({ code: "custom", path: ["AI_PROVIDER"], message: "fake provider is not allowed in production" });
    }
  });

export type Env = z.infer<typeof schema> & { COOKIE_SECURE: boolean };

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${lines}`);
  }
  const env = parsed.data;
  return { ...env, COOKIE_SECURE: env.COOKIE_SECURE ?? env.NODE_ENV === "production" };
}
