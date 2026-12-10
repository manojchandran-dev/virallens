import type { Tx } from "../../shared/db.js";

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentName: string;
  versionNumber: number;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  /** Cosine similarity 0..1 (higher is closer). */
  similarity: number;
  /** True when the chunk also matched the full-text query. */
  keywordMatch: boolean;
  score: number;
}

export interface RetrievalParams {
  userId: string;
  documentIds: string[];
  queryText: string;
  queryEmbedding: number[];
  topK: number;
  /** Only chunks embedded with this model are comparable with the query vector. */
  embeddingModel: string;
}

export const toVectorLiteral = (v: number[]): string => `[${v.join(",")}]`;

/**
 * Evidence gate: only call the LLM when something plausibly relevant was found,
 * either semantically close or a keyword hit.
 */
export function isEvidenceSufficient(chunks: RetrievedChunk[], minSimilarity: number): boolean {
  return chunks.some((c) => c.similarity >= minSimilarity || c.keywordMatch);
}

interface Row {
  id: string;
  documentId: string;
  title: string;
  versionNumber: number;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  sim: number;
  fts_rank: number | null;
  score: number;
}

/**
 * Hybrid retrieval (vector + Postgres full-text, fused with Reciprocal Rank Fusion).
 *
 * Isolation and versioning are enforced in the `scoped` CTE, independent of
 * the LLM and in addition to RLS:
 *  - c."userId" and d."userId" must equal the caller
 *  - only the requested documents, and only READY (not DELETING) ones
 *  - chunk.versionId must equal document.activeVersionId  => obsolete or
 *    not-yet-activated versions can never be returned
 *
 * Must run inside `Database.withTenant` so RLS applies as well.
 */
export class RetrievalService {
  async retrieve(tx: Tx, p: RetrievalParams): Promise<RetrievedChunk[]> {
    if (p.documentIds.length === 0) return [];
    const vec = toVectorLiteral(p.queryEmbedding);
    const candidates = p.topK * 3;

    const rows = await tx.$queryRaw<Row[]>`
      WITH scoped AS (
        SELECT c."id", c."documentId", d."title", v."versionNumber", c."pageNumber", c."chunkIndex",
               c."content", c."embedding"
        FROM "DocumentChunk" c
        JOIN "Document" d ON d."id" = c."documentId" AND d."activeVersionId" = c."versionId"
        JOIN "DocumentVersion" v ON v."id" = c."versionId" AND v."status" = 'READY' AND v."embeddingModel" = ${p.embeddingModel}
        WHERE c."userId" = ${p.userId}::uuid
          AND d."userId" = ${p.userId}::uuid
          AND d."status" = 'READY'
          AND c."documentId" = ANY(${p.documentIds}::uuid[])
          AND c."embedding" IS NOT NULL
      ),
      vec AS (
        SELECT "id", row_number() OVER (ORDER BY "embedding" <=> ${vec}::vector) AS rnk
        FROM scoped ORDER BY "embedding" <=> ${vec}::vector LIMIT ${candidates}
      ),
      fts AS (
        SELECT s."id", ts_rank_cd(to_tsvector('english', s."content"), q) AS rank,
               row_number() OVER (ORDER BY ts_rank_cd(to_tsvector('english', s."content"), q) DESC) AS rnk
        FROM scoped s, websearch_to_tsquery('english', ${p.queryText}) q
        WHERE to_tsvector('english', s."content") @@ q
        ORDER BY rank DESC LIMIT ${candidates}
      )
      SELECT s."id", s."documentId", s."title", s."versionNumber", s."pageNumber", s."chunkIndex", s."content",
             (1 - (s."embedding" <=> ${vec}::vector))::float8 AS sim,
             fts.rank::float8 AS fts_rank,
             (COALESCE(1.0 / (60 + vec.rnk), 0) + COALESCE(1.0 / (60 + fts.rnk), 0))::float8 AS score
      FROM scoped s
      LEFT JOIN vec ON vec."id" = s."id"
      LEFT JOIN fts ON fts."id" = s."id"
      WHERE vec."id" IS NOT NULL OR fts."id" IS NOT NULL
      ORDER BY score DESC
      LIMIT ${p.topK}`;

    return rows.map((r) => ({
      chunkId: r.id,
      documentId: r.documentId,
      documentName: r.title,
      versionNumber: r.versionNumber,
      pageNumber: r.pageNumber,
      chunkIndex: r.chunkIndex,
      content: r.content,
      similarity: Number(r.sim),
      keywordMatch: r.fts_rank !== null,
      score: Number(r.score),
    }));
  }
}
