/**
 * Re-queues processing for active versions that were embedded with a different model than the
 * one currently configured (e.g. after switching AI_PROVIDER). The stored PDF is re-read, so users
 * do not need to re-upload. The running API worker picks the jobs up.
 *   Env: MIGRATE_DATABASE_URL (owner), EMBEDDING_MODEL (the model name now in use)
 */
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const url = process.env.MIGRATE_DATABASE_URL;
const model = process.env.EMBEDDING_MODEL;
if (!url || !model) throw new Error("MIGRATE_DATABASE_URL and EMBEDDING_MODEL are required");

const prisma = new PrismaClient({ datasources: { db: { url } } });
try {
  const stale = await prisma.$queryRaw<Array<{ id: string; userId: string }>>`
    UPDATE "DocumentVersion" v SET "status" = 'UPLOADED', "updatedAt" = now()
    FROM "Document" d
    WHERE d."activeVersionId" = v."id" AND d."status" = 'READY' AND v."status" = 'READY'
      AND v."embeddingModel" IS DISTINCT FROM ${model}
    RETURNING v."id", v."userId"`;
  for (const v of stale) {
    await prisma.$executeRaw`
      INSERT INTO "Job" ("id","type","payload","dedupeKey","updatedAt")
      VALUES (${randomUUID()}::uuid, 'process_version', ${JSON.stringify({ versionId: v.id, userId: v.userId })}::jsonb, ${`process:${v.id}`}, now())
      ON CONFLICT ("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "status" IN ('PENDING','RUNNING') DO NOTHING`;
  }
  console.log(`re-queued ${stale.length} version(s) for model ${model}`);
} finally {
  await prisma.$disconnect();
}
