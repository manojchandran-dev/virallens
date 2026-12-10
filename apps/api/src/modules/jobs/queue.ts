import { randomUUID } from "node:crypto";
import type { Logger } from "pino";
import type { Database, Tx } from "../../shared/db.js";

export interface JobRecord {
  id: string;
  type: string;
  payload: unknown;
  attempts: number;
  maxAttempts: number;
}

export interface EnqueueOptions {
  /** Active jobs (pending/running) with the same key are not duplicated. */
  dedupeKey?: string;
  runAt?: Date;
  maxAttempts?: number;
}

/** Port: swap the Postgres implementation for BullMQ/SQS later without touching use cases. */
export interface JobQueue {
  enqueue(type: string, payload: unknown, opts?: EnqueueOptions, tx?: Tx): Promise<void>;
  claim(workerId: string): Promise<JobRecord | null>;
  complete(jobId: string): Promise<void>;
  fail(job: JobRecord, error: string): Promise<void>;
}

const STALE_LOCK_MINUTES = 10;

export class PostgresJobQueue implements JobQueue {
  constructor(private readonly db: Database) {}

  async enqueue(type: string, payload: unknown, opts: EnqueueOptions = {}, tx?: Tx): Promise<void> {
    const client = tx ?? this.db.system;
    await client.$executeRaw`
      INSERT INTO "Job" ("id", "type", "payload", "runAt", "maxAttempts", "dedupeKey", "updatedAt")
      VALUES (${randomUUID()}::uuid, ${type}, ${JSON.stringify(payload)}::jsonb, ${opts.runAt ?? new Date()},
              ${opts.maxAttempts ?? 3}, ${opts.dedupeKey ?? null}, now())
      ON CONFLICT ("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "status" IN ('PENDING', 'RUNNING')
      DO NOTHING`;
  }

  async claim(workerId: string): Promise<JobRecord | null> {
    const rows = await this.db.system.$queryRaw<JobRecord[]>`
      UPDATE "Job" SET "status" = 'RUNNING', "lockedAt" = now(), "lockedBy" = ${workerId},
                       "attempts" = "attempts" + 1, "updatedAt" = now()
      WHERE "id" = (
        SELECT "id" FROM "Job"
        WHERE ("status" = 'PENDING' AND "runAt" <= now())
           OR ("status" = 'RUNNING' AND "lockedAt" < now() - make_interval(mins => ${STALE_LOCK_MINUTES}::int))
        ORDER BY "runAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1)
      RETURNING "id", "type", "payload", "attempts", "maxAttempts"`;
    return rows[0] ?? null;
  }

  async complete(jobId: string): Promise<void> {
    await this.db.system.job.update({ where: { id: jobId }, data: { status: "DONE", lockedAt: null, lockedBy: null } });
  }

  async fail(job: JobRecord, error: string): Promise<void> {
    const exhausted = job.attempts >= job.maxAttempts;
    const backoffMs = Math.min(60_000, 2 ** job.attempts * 2_000);
    await this.db.system.job.update({
      where: { id: job.id },
      data: {
        status: exhausted ? "FAILED" : "PENDING",
        runAt: new Date(Date.now() + backoffMs),
        lastError: error.slice(0, 500),
        lockedAt: null,
        lockedBy: null,
      },
    });
  }
}

export type JobHandler = (payload: unknown, job: JobRecord) => Promise<void>;

/** Polling worker. Handlers must be idempotent (jobs are at-least-once). */
export class Worker {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private stopped = true;
  private readonly workerId = `worker-${randomUUID().slice(0, 8)}`;

  constructor(
    private readonly queue: JobQueue,
    private readonly handlers: Record<string, JobHandler>,
    private readonly logger: Logger,
    private readonly pollMs: number,
  ) {}

  start(): void {
    this.stopped = false;
    this.schedule(0);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    while (this.running) await new Promise((r) => setTimeout(r, 25));
  }

  /** Processes at most one job. Exposed for deterministic tests. */
  async runOnce(): Promise<boolean> {
    const job = await this.queue.claim(this.workerId);
    if (!job) return false;
    const handler = this.handlers[job.type];
    try {
      if (!handler) throw new Error(`No handler for job type ${job.type}`);
      await handler(job.payload, job);
      await this.queue.complete(job.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : "unknown error";
      this.logger.warn({ jobId: job.id, type: job.type, attempts: job.attempts, err: message }, "job failed");
      await this.queue.fail(job, message);
    }
    return true;
  }

  /** Drains the queue; test helper. */
  async drain(maxJobs = 100): Promise<number> {
    let n = 0;
    while (n < maxJobs && (await this.runOnce())) n++;
    return n;
  }

  private schedule(delay: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(async () => {
      this.running = true;
      let didWork = false;
      try {
        didWork = await this.runOnce();
      } catch (err) {
        this.logger.error({ err: err instanceof Error ? err.message : String(err) }, "worker loop error");
      } finally {
        this.running = false;
      }
      this.schedule(didWork ? 0 : this.pollMs);
    }, delay);
  }
}
