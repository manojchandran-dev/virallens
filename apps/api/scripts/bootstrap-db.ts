/**
 * One-shot bootstrap used by `docker compose up`: sets the password of the
 * restricted `app_user` role (created by migration 0002). Runs as the DB owner.
 * Env: MIGRATE_DATABASE_URL (owner), APP_DB_PASSWORD.
 */
import { PrismaClient } from "@prisma/client";

const url = process.env.MIGRATE_DATABASE_URL;
const password = process.env.APP_DB_PASSWORD;
if (!url || !password) throw new Error("MIGRATE_DATABASE_URL and APP_DB_PASSWORD are required");
if (!/^[A-Za-z0-9_-]{8,64}$/.test(password)) throw new Error("APP_DB_PASSWORD must be 8-64 chars of [A-Za-z0-9_-]");

const prisma = new PrismaClient({ datasources: { db: { url } } });
try {
  // DDL cannot be parameterised; the password is validated against a strict charset above.
  await prisma.$executeRawUnsafe(`ALTER ROLE app_user PASSWORD '${password}'`);
  console.log("app_user password configured");
} finally {
  await prisma.$disconnect();
}
