import type { Logger } from "pino";
import type { Env } from "./config/env.js";
import { AuthService } from "./modules/auth/authService.js";
import { ConversationService } from "./modules/conversations/conversationService.js";
import { DocumentService, JOB_PROCESS_VERSION, JOB_PURGE_DOCUMENT } from "./modules/documents/documentService.js";
import { FakeEmbedder, VoyageEmbedder, type Embedder } from "./modules/embeddings/embedder.js";
import { ClaudeAnswerGenerator } from "./modules/generation/claudeGenerator.js";
import { FakeAnswerGenerator } from "./modules/generation/fakeGenerator.js";
import type { AnswerGenerator } from "./modules/generation/types.js";
import { PostgresJobQueue, Worker, type JobQueue } from "./modules/jobs/queue.js";
import { PdfJsExtractor, type PdfExtractor } from "./modules/processing/pdfExtractor.js";
import { ProcessingService, type ProcessPayload } from "./modules/processing/processingService.js";
import { RetrievalService } from "./modules/retrieval/retrievalService.js";
import { Database } from "./shared/db.js";
import { LocalFileStorage, type FileStorage } from "./shared/storage.js";

export interface Container {
  env: Env;
  logger: Logger;
  db: Database;
  storage: FileStorage;
  queue: JobQueue;
  auth: AuthService;
  documents: DocumentService;
  processing: ProcessingService;
  retrieval: RetrievalService;
  conversations: ConversationService;
  worker: Worker;
  maxUploadBytes: number;
}

export interface Overrides {
  storage?: FileStorage;
  embedder?: Embedder;
  generator?: AnswerGenerator;
  extractor?: PdfExtractor;
}

/** Composition root: the only place concrete implementations are chosen. */
export function buildContainer(env: Env, logger: Logger, db: Database, overrides: Overrides = {}): Container {
  const storage = overrides.storage ?? new LocalFileStorage(env.STORAGE_LOCAL_DIR);
  const queue = new PostgresJobQueue(db);
  const live = env.AI_PROVIDER === "live";
  const embedder: Embedder =
    overrides.embedder ?? (live ? new VoyageEmbedder(env.VOYAGE_API_KEY!, env.VOYAGE_MODEL, env.EMBEDDING_DIMENSIONS) : new FakeEmbedder(env.EMBEDDING_DIMENSIONS));
  const generator: AnswerGenerator =
    overrides.generator ?? (live ? new ClaudeAnswerGenerator(env.ANTHROPIC_API_KEY!, env.ANTHROPIC_MODEL, env.ANTHROPIC_MAX_TOKENS) : new FakeAnswerGenerator());

  const maxUploadBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  const documents = new DocumentService(db, storage, queue, maxUploadBytes);
  const processing = new ProcessingService(
    db,
    storage,
    overrides.extractor ?? new PdfJsExtractor(),
    embedder,
    { maxTokens: env.CHUNK_MAX_TOKENS, overlapTokens: env.CHUNK_OVERLAP_TOKENS },
    logger,
  );
  const retrieval = new RetrievalService();
  const conversations = new ConversationService(db, embedder, retrieval, generator, {
    topK: env.RETRIEVAL_TOP_K,
    minSimilarity: env.RETRIEVAL_MIN_SIMILARITY,
    historyTurns: 4,
  });

  const worker = new Worker(
    queue,
    {
      [JOB_PROCESS_VERSION]: (payload, job) => processing.process(payload as ProcessPayload, job.attempts, job.maxAttempts),
      [JOB_PURGE_DOCUMENT]: (payload) => {
        const p = payload as { userId: string; documentId: string };
        return documents.purge(p.userId, p.documentId);
      },
    },
    logger,
    env.WORKER_POLL_MS,
  );

  return {
    env, logger, db, storage, queue,
    auth: new AuthService(db, env.SESSION_TTL_HOURS * 3_600_000),
    documents, processing, retrieval, conversations, worker, maxUploadBytes,
  };
}
