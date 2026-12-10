import { Prisma, PrismaClient } from "@prisma/client";

export type Tx = Prisma.TransactionClient;

/**
 * The only way application code touches tenant data.
 *
 * `withTenant` opens a transaction and sets `app.user_id` (transaction-local,
 * so it is safe with connection pooling). PostgreSQL Row-Level Security
 * policies then restrict every query in the transaction to that user's rows,
 * independent of any WHERE clause written in application code.
 */
export class Database {
  constructor(readonly prisma: PrismaClient) {}

  withTenant<T>(userId: string, fn: (tx: Tx) => Promise<T>, timeoutMs = 30_000): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`;
        return fn(tx);
      },
      { timeout: timeoutMs, maxWait: 10_000 },
    );
  }

  /** For tables without tenant RLS (User, Session, Job). Never use for tenant tables. */
  get system(): PrismaClient {
    return this.prisma;
  }

  async ping(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  disconnect(): Promise<void> {
    return this.prisma.$disconnect();
  }
}

export function createDatabase(url: string): Database {
  return new Database(new PrismaClient({ datasources: { db: { url } } }));
}
