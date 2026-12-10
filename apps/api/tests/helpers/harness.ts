import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { loadEnv } from "../../src/config/env.js";
import { buildContainer, type Container } from "../../src/container.js";
import { createDatabase } from "../../src/shared/db.js";
import { createLogger } from "../../src/shared/logger.js";

/**
 * Integration tests need a real PostgreSQL with pgvector, migrated, with the app_user role usable.
 *   TEST_DATABASE_URL        -> connects as app_user (RLS enforced), what the app uses
 *   TEST_ADMIN_DATABASE_URL  -> owner/superuser, used only to reset and inspect data
 */
export const dbConfigured = Boolean(process.env.TEST_DATABASE_URL && process.env.TEST_ADMIN_DATABASE_URL);

export interface Harness {
  container: Container;
  app: ReturnType<typeof createApp>;
  admin: PrismaClient;
  reset(): Promise<void>;
  close(): Promise<void>;
  drain(): Promise<number>;
}

export async function createHarness(): Promise<Harness> {
  const storageDir = await mkdtemp(path.join(tmpdir(), "vl-int-"));
  const env = loadEnv({
    NODE_ENV: "test",
    DATABASE_URL: process.env.TEST_DATABASE_URL!,
    AI_PROVIDER: "fake",
    STORAGE_LOCAL_DIR: storageDir,
    LOG_LEVEL: "silent",
    WORKER_ENABLED: "false",
  });
  const db = createDatabase(env.DATABASE_URL);
  const container = buildContainer(env, createLogger("silent"), db);
  const admin = new PrismaClient({ datasources: { db: { url: process.env.TEST_ADMIN_DATABASE_URL! } } });
  return {
    container,
    app: createApp(container),
    admin,
    reset: async () => {
      await admin.$executeRawUnsafe('TRUNCATE "User", "Job" CASCADE');
    },
    close: async () => {
      await db.disconnect();
      await admin.$disconnect();
    },
    drain: () => container.worker.drain(),
  };
}

let counter = 0;
export async function registerUser(app: Harness["app"], label = "user") {
  const agent = request.agent(app);
  const email = `${label}${++counter}-${Date.now()}@example.com`;
  const res = await agent.post("/api/v1/auth/register").send({ email, name: label, password: "correct-horse-battery" });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, email, id: res.body.data.id as string };
}
