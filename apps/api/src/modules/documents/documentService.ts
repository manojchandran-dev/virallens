import { createHash, randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import type { Prisma } from "@prisma/client";
import type {
  DocumentDetailDto,
  DocumentDto,
  DocumentStatsDto,
  DocumentVersionDto,
  ListDocumentsQuery,
  Paginated,
} from "@virallens/contracts";
import type { Database, Tx } from "../../shared/db.js";
import { Errors } from "../../shared/errors.js";
import type { FileStorage } from "../../shared/storage.js";
import type { JobQueue } from "../jobs/queue.js";
import { titleFromFilename, validatePdfUpload, type UploadedFile } from "./fileValidation.js";

export const JOB_PROCESS_VERSION = "process_version";
export const JOB_PURGE_DOCUMENT = "purge_document";

type VersionRow = Prisma.DocumentVersionGetPayload<object>;
type DocumentWithVersions = Prisma.DocumentGetPayload<{ include: { versions: true } }>;

const toVersionDto = (v: VersionRow): DocumentVersionDto => ({
  id: v.id,
  versionNumber: v.versionNumber,
  status: v.status,
  originalFilename: v.originalFilename,
  sizeBytes: v.sizeBytes,
  pageCount: v.pageCount,
  errorCode: v.errorCode,
  errorMessage: v.errorMessage,
  createdAt: v.createdAt.toISOString(),
});

export function toDocumentDto(d: DocumentWithVersions): DocumentDto {
  const sorted = [...d.versions].sort((a, b) => b.versionNumber - a.versionNumber);
  const latest = sorted[0] ?? null;
  const pending = latest && latest.id !== d.activeVersionId && latest.status !== "SUPERSEDED" ? latest : null;
  return {
    id: d.id,
    title: d.title,
    status: d.status,
    activeVersionId: d.activeVersionId,
    pendingVersion: pending ? toVersionDto(pending) : null,
    latestVersion: latest ? toVersionDto(latest) : null,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

const VISIBLE: Prisma.DocumentWhereInput = { status: { notIn: ["DELETING", "DELETED"] } };

export class DocumentService {
  constructor(
    private readonly db: Database,
    private readonly storage: FileStorage,
    private readonly queue: JobQueue,
    private readonly maxUploadBytes: number,
  ) {}

  /** Creates a document with its first version. */
  async upload(userId: string, file: UploadedFile | undefined): Promise<DocumentDto> {
    validatePdfUpload(file, this.maxUploadBytes);
    const storageKey = this.newKey(userId);
    await this.storage.put(storageKey, file.buffer);
    try {
      return await this.db.withTenant(userId, async (tx) => {
        const doc = await tx.document.create({
          data: { userId, title: titleFromFilename(file.originalname), status: "UPLOADED" },
        });
        const version = await tx.documentVersion.create({
          data: this.versionData(doc.id, userId, 1, file, storageKey),
        });
        await this.queue.enqueue(JOB_PROCESS_VERSION, { versionId: version.id, userId }, { dedupeKey: `process:${version.id}` }, tx);
        return toDocumentDto({ ...doc, versions: [version] });
      });
    } catch (err) {
      await this.storage.delete(storageKey).catch(() => undefined); // compensate orphaned file
      throw err;
    }
  }

  /** Adds a new version. The currently active version keeps serving until the new one is READY. */
  async addVersion(userId: string, documentId: string, file: UploadedFile | undefined): Promise<DocumentDto> {
    validatePdfUpload(file, this.maxUploadBytes);
    const storageKey = this.newKey(userId);
    await this.storage.put(storageKey, file.buffer);
    try {
      return await this.db.withTenant(userId, async (tx) => {
        // Row lock serialises concurrent uploads so version numbers stay unique and gapless.
        const locked = await tx.$queryRaw<Array<{ status: string }>>`
          SELECT "status" FROM "Document" WHERE "id" = ${documentId}::uuid AND "userId" = ${userId}::uuid FOR UPDATE`;
        if (!locked[0] || locked[0].status === "DELETING" || locked[0].status === "DELETED") throw Errors.notFound("Document");

        const inFlight = await tx.documentVersion.count({
          where: { documentId, status: { in: ["UPLOADED", "PROCESSING"] } },
        });
        if (inFlight > 0) throw Errors.conflict("VERSION_IN_PROGRESS", "A previous version is still being processed");

        const last = await tx.documentVersion.aggregate({ where: { documentId }, _max: { versionNumber: true } });
        const version = await tx.documentVersion.create({
          data: this.versionData(documentId, userId, (last._max.versionNumber ?? 0) + 1, file, storageKey),
        });
        await this.queue.enqueue(JOB_PROCESS_VERSION, { versionId: version.id, userId }, { dedupeKey: `process:${version.id}` }, tx);
        const doc = await tx.document.findUniqueOrThrow({ where: { id: documentId }, include: { versions: true } });
        return toDocumentDto(doc);
      });
    } catch (err) {
      await this.storage.delete(storageKey).catch(() => undefined);
      throw err;
    }
  }

  /** Re-queues a FAILED version. */
  async retryVersion(userId: string, documentId: string, versionId: string): Promise<void> {
    await this.db.withTenant(userId, async (tx) => {
      const v = await tx.documentVersion.findFirst({ where: { id: versionId, documentId, document: VISIBLE } });
      if (!v) throw Errors.notFound("Version");
      if (v.status !== "FAILED") throw Errors.conflict("NOT_RETRYABLE", "Only failed versions can be retried");
      await tx.documentVersion.update({ where: { id: v.id }, data: { status: "UPLOADED", errorCode: null, errorMessage: null, attempts: 0 } });
      await tx.document.updateMany({ where: { id: documentId, activeVersionId: null }, data: { status: "UPLOADED" } });
      await this.queue.enqueue(JOB_PROCESS_VERSION, { versionId: v.id, userId }, { dedupeKey: `process:${v.id}` }, tx);
    });
  }

  async list(userId: string, q: ListDocumentsQuery): Promise<Paginated<DocumentDto>> {
    const where: Prisma.DocumentWhereInput = {
      userId,
      ...VISIBLE,
      ...(q.status ? { status: q.status } : {}),
      ...(q.search ? { title: { contains: q.search, mode: "insensitive" } } : {}),
    };
    return this.db.withTenant(userId, async (tx) => {
      const [total, rows] = await Promise.all([
        tx.document.count({ where }),
        tx.document.findMany({
          where,
          include: { versions: true },
          orderBy: { createdAt: "desc" },
          skip: (q.page - 1) * q.pageSize,
          take: q.pageSize,
        }),
      ]);
      return {
        data: rows.map(toDocumentDto),
        pagination: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) },
      };
    });
  }

  async stats(userId: string): Promise<DocumentStatsDto> {
    return this.db.withTenant(userId, async (tx) => {
      const base = { userId, ...VISIBLE };
      const [total, ready, processing, failed, recent] = await Promise.all([
        tx.document.count({ where: base }),
        tx.document.count({ where: { ...base, status: "READY" } }),
        tx.document.count({ where: { ...base, status: { in: ["UPLOADED", "PROCESSING"] } } }),
        tx.document.count({ where: { ...base, status: "FAILED" } }),
        tx.document.findMany({ where: base, include: { versions: true }, orderBy: { createdAt: "desc" }, take: 5 }),
      ]);
      return { total, ready, processing, failed, recent: recent.map(toDocumentDto) };
    });
  }

  async get(userId: string, documentId: string): Promise<DocumentDetailDto> {
    return this.db.withTenant(userId, async (tx) => {
      const doc = await tx.document.findFirst({ where: { id: documentId, userId, ...VISIBLE }, include: { versions: true } });
      if (!doc) throw Errors.notFound("Document");
      return {
        ...toDocumentDto(doc),
        versions: [...doc.versions].sort((a, b) => b.versionNumber - a.versionNumber).map(toVersionDto),
      };
    });
  }

  /** Streams the original PDF of the requested version (default: active, else latest). */
  async openFile(userId: string, documentId: string, versionNumber?: number): Promise<{ stream: Readable; size: number; filename: string }> {
    const version = await this.db.withTenant(userId, async (tx) => {
      const doc = await tx.document.findFirst({ where: { id: documentId, userId, ...VISIBLE }, include: { versions: true } });
      if (!doc) throw Errors.notFound("Document");
      const v = versionNumber
        ? doc.versions.find((x) => x.versionNumber === versionNumber)
        : (doc.versions.find((x) => x.id === doc.activeVersionId) ?? [...doc.versions].sort((a, b) => b.versionNumber - a.versionNumber)[0]);
      if (!v) throw Errors.notFound("Version");
      return v;
    });
    try {
      const { stream, size } = await this.storage.stream(version.storageKey);
      return { stream, size, filename: version.originalFilename };
    } catch {
      throw Errors.notFound("File");
    }
  }

  /**
   * Marks the document DELETING (instantly hidden from lists and retrieval) and
   * queues the physical purge. Idempotent: repeating it, or deleting a document
   * that is already gone, succeeds.
   */
  async requestDelete(userId: string, documentId: string): Promise<void> {
    await this.db.withTenant(userId, async (tx) => {
      const doc = await tx.document.findFirst({ where: { id: documentId, userId } });
      if (!doc) return;
      if (doc.status !== "DELETING") await tx.document.update({ where: { id: documentId }, data: { status: "DELETING" } });
      await this.queue.enqueue(JOB_PURGE_DOCUMENT, { documentId, userId }, { dedupeKey: `purge:${documentId}`, maxAttempts: 8 }, tx);
    });
  }

  /**
   * Job handler. Safe to run repeatedly: files are removed first (missing =
   * success), then all rows. If a step fails the document stays DELETING and
   * the queue retries.
   */
  async purge(userId: string, documentId: string): Promise<void> {
    const keys = await this.db.withTenant(userId, async (tx) => {
      const versions = await tx.documentVersion.findMany({ where: { documentId }, select: { storageKey: true } });
      return versions.map((v) => v.storageKey);
    });
    for (const key of keys) await this.storage.delete(key);

    await this.db.withTenant(userId, async (tx) => {
      await this.redactCitations(tx, userId, documentId);
      await tx.document.deleteMany({ where: { id: documentId, userId } }); // cascades versions, chunks, links
    });
  }

  /** Chat history keeps a citation snapshot; strip the extracted text once the document is gone. */
  private async redactCitations(tx: Tx, userId: string, documentId: string): Promise<void> {
    await tx.$executeRaw`
      UPDATE "Message" SET "citations" = (
        SELECT COALESCE(jsonb_agg(CASE WHEN c->>'documentId' = ${documentId}
                                       THEN c || '{"available": false, "snippet": ""}'::jsonb ELSE c END), '[]'::jsonb)
        FROM jsonb_array_elements("citations") c)
      WHERE "userId" = ${userId}::uuid
        AND "citations" @> jsonb_build_array(jsonb_build_object('documentId', ${documentId}::text))`;
  }

  private newKey(userId: string): string {
    return `users/${userId}/${randomUUID()}.pdf`;
  }

  private versionData(documentId: string, userId: string, versionNumber: number, file: UploadedFile, storageKey: string): Prisma.DocumentVersionUncheckedCreateInput {
    return {
      documentId,
      userId,
      versionNumber,
      originalFilename: file.originalname.replace(/^.*[\\/]/, "").slice(0, 255),
      storageKey,
      sha256: createHash("sha256").update(file.buffer).digest("hex"),
      sizeBytes: file.size,
      mimeType: file.mimetype,
    };
  }
}
