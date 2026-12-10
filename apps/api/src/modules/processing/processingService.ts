import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { Logger } from "pino";
import type { Database, Tx } from "../../shared/db.js";
import type { FileStorage } from "../../shared/storage.js";
import { EmbeddingError, type Embedder } from "../embeddings/embedder.js";
import { toVectorLiteral } from "../retrieval/retrievalService.js";
import { chunkPages, type ChunkOptions, type TextChunk } from "./chunker.js";
import { normalizeText } from "./normalize.js";
import { PdfExtractionError, type PdfExtractor } from "./pdfExtractor.js";

/** Failure that retrying will not fix. */
class PermanentProcessingError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

const MIN_TEXT_CHARS = 20;
const INSERT_BATCH = 100;

export interface ProcessPayload {
  versionId: string;
  userId: string;
}

export class ProcessingService {
  constructor(
    private readonly db: Database,
    private readonly storage: FileStorage,
    private readonly extractor: PdfExtractor,
    private readonly embedder: Embedder,
    private readonly chunkOpts: ChunkOptions,
    private readonly logger: Logger,
  ) {}

  /**
   * Job handler for `process_version`. Idempotent: READY/SUPERSEDED versions and
   * versions of documents being deleted are skipped. Transient failures are
   * rethrown so the queue retries with backoff; permanent failures (or the last
   * attempt) mark the version FAILED.
   */
  async process(payload: ProcessPayload, attempt: number, maxAttempts: number): Promise<void> {
    const { versionId, userId } = payload;
    const version = await this.db.withTenant(userId, async (tx) => {
      const v = await tx.documentVersion.findUnique({ where: { id: versionId }, include: { document: true } });
      if (!v || v.document.status === "DELETING" || v.document.status === "DELETED") return null;
      if (v.status === "READY" || v.status === "SUPERSEDED") return null;
      await tx.documentVersion.update({ where: { id: versionId }, data: { status: "PROCESSING", attempts: { increment: 1 } } });
      if (!v.document.activeVersionId) await tx.document.update({ where: { id: v.documentId }, data: { status: "PROCESSING" } });
      return v;
    });
    if (!version) return;

    try {
      const data = await this.storage.get(version.storageKey);
      const extracted = await this.extractor.extract(data);

      const pages = extracted.pages
        .map((p) => ({ pageNumber: p.pageNumber, text: normalizeText(p.text) }))
        .filter((p) => p.text.length > 0);
      if (pages.reduce((n, p) => n + p.text.length, 0) < MIN_TEXT_CHARS) {
        throw new PermanentProcessingError("NO_EXTRACTABLE_TEXT", "No extractable text found. Scanned PDFs are not supported yet (OCR is planned).");
      }

      const chunks = chunkPages(pages, this.chunkOpts);
      const vectors = await this.embedder.embedDocuments(chunks.map((c) => c.content));

      await this.activate(userId, versionId, version.documentId, chunks, vectors, {
        pageCount: extracted.info.pageCount,
        pdfTitle: extracted.info.title ?? null,
        pdfAuthor: extracted.info.author ?? null,
        tablePages: extracted.pages.filter((p) => p.hasTable).map((p) => p.pageNumber),
      });
      this.logger.info({ versionId, chunks: chunks.length }, "version processed");
    } catch (err) {
      const permanent = this.classify(err);
      if (permanent || attempt >= maxAttempts) {
        await this.markFailed(userId, versionId, version.documentId, permanent ?? { code: "PROCESSING_FAILED", message: "Processing failed. You can retry." });
        this.logger.warn({ versionId, code: permanent?.code ?? "PROCESSING_FAILED" }, "version processing failed");
        return; // handled: do not retry the job
      }
      throw err;
    }
  }

  private classify(err: unknown): { code: string; message: string } | null {
    if (err instanceof PermanentProcessingError) return { code: err.code, message: err.message };
    if (err instanceof PdfExtractionError) {
      return { code: err.code, message: err.code === "PDF_ENCRYPTED" ? "The PDF is password protected." : "The PDF could not be read." };
    }
    if (err instanceof EmbeddingError && !err.retryable) return { code: "EMBEDDING_FAILED", message: "Embedding generation failed." };
    return null;
  }

  /**
   * Single transaction that makes the version visible:
   * chunks inserted -> version READY -> document.activeVersionId switched ->
   * previous version SUPERSEDED and its chunks removed. Before commit nothing
   * is retrievable (retrieval joins on activeVersionId); after commit only the
   * new version is. A rollback leaves the previous version untouched.
   */
  private async activate(
    userId: string,
    versionId: string,
    documentId: string,
    chunks: TextChunk[],
    vectors: number[][],
    meta: Record<string, unknown>,
  ): Promise<void> {
    await this.db.withTenant(
      userId,
      async (tx) => {
        const [doc] = await tx.$queryRaw<Array<{ status: string; activeVersionId: string | null }>>`
          SELECT "status", "activeVersionId" FROM "Document" WHERE "id" = ${documentId}::uuid FOR UPDATE`;
        if (!doc || doc.status === "DELETING" || doc.status === "DELETED") return; // deleted while processing

        await tx.documentChunk.deleteMany({ where: { versionId } }); // retry safety
        await this.insertChunks(tx, userId, documentId, versionId, chunks, vectors);

        await tx.documentVersion.update({
          where: { id: versionId },
          data: {
            status: "READY",
            pageCount: typeof meta.pageCount === "number" ? meta.pageCount : null,
            embeddingModel: this.embedder.model,
            errorCode: null,
            errorMessage: null,
            metadata: meta as object,
          },
        });

        if (doc.activeVersionId && doc.activeVersionId !== versionId) {
          await tx.documentVersion.update({ where: { id: doc.activeVersionId }, data: { status: "SUPERSEDED" } });
          await tx.documentChunk.deleteMany({ where: { versionId: doc.activeVersionId } });
        }
        await tx.document.update({ where: { id: documentId }, data: { activeVersionId: versionId, status: "READY" } });
      },
      120_000,
    );
  }

  private async insertChunks(tx: Tx, userId: string, documentId: string, versionId: string, chunks: TextChunk[], vectors: number[][]): Promise<void> {
    for (let i = 0; i < chunks.length; i += INSERT_BATCH) {
      const rows = chunks.slice(i, i + INSERT_BATCH).map((c, j) => {
        const vec = vectors[i + j];
        if (!vec) throw new Error("embedding count mismatch");
        return Prisma.sql`(${randomUUID()}::uuid, ${userId}::uuid, ${documentId}::uuid, ${versionId}::uuid, ${c.chunkIndex},
          ${c.pageNumber}, ${c.content}, ${c.tokenCount}, ${toVectorLiteral(vec)}::vector,
          ${JSON.stringify({ isTable: c.isTable })}::jsonb, now())`;
      });
      // One round trip per batch (not per chunk): matters a lot with a remote database.
      await tx.$executeRaw`
        INSERT INTO "DocumentChunk"
          ("id","userId","documentId","versionId","chunkIndex","pageNumber","content","tokenCount","embedding","metadata","updatedAt")
        VALUES ${Prisma.join(rows)}`;
    }
  }

  private async markFailed(userId: string, versionId: string, documentId: string, error: { code: string; message: string }): Promise<void> {
    await this.db.withTenant(userId, async (tx) => {
      await tx.documentChunk.deleteMany({ where: { versionId } });
      await tx.documentVersion.updateMany({
        where: { id: versionId, status: { in: ["UPLOADED", "PROCESSING"] } },
        data: { status: "FAILED", errorCode: error.code, errorMessage: error.message },
      });
      // A failed replacement must not change the working document's status.
      await tx.document.updateMany({ where: { id: documentId, activeVersionId: null, status: { notIn: ["DELETING", "DELETED"] } }, data: { status: "FAILED" } });
    });
  }
}
