# ViralLens – Technical Architecture (Phase 1)

Status: proposal. Nothing below is implemented yet.

## 1. Acceptance criteria

| # | Criterion | Verified by |
|---|-----------|-------------|
| A1 | Register/login/logout; argon2id hashes; HTTP-only cookie session | integration |
| A2 | Upload PDF (type/ext/MIME/magic-byte/size validated); returns `UPLOADED`/`PROCESSING` | integration |
| A3 | Async processing: page-aware extraction → chunks → Voyage embeddings → pgvector → version `READY` | integration (fake embedder) + manual live run |
| A4 | Failed processing is visible, retryable, never searchable | integration |
| A5 | Question → hybrid retrieval scoped to user + active version → Claude → answer with citations (doc, version, page) | integration (fake LLM) + e2e |
| A6 | Insufficient evidence → explicit "not found" answer, zero citations | unit + integration |
| A7 | Citations only reference chunks that were actually retrieved (validated server-side) | unit |
| A8 | New version: processed independently, atomic switch, old chunks never retrievable, failed replacement keeps old version live | integration |
| A9 | User B can never read/query/delete user A's documents, chunks, conversations (API and DB level) | integration + RLS test |
| A10 | Delete is idempotent: DB rows, chunks, files, chats' citations handled; retry-safe | integration |
| A11 | Frontend: 9 screens, real API, loading/empty/error states, citation click opens PDF at page | e2e |
| A12 | `tsc --noEmit` clean in strict mode in both apps; env validated at startup | CI script |

## 2. Repository layout

```
/
├─ apps/
│  ├─ api/                     Express + TS (modular monolith)
│  │  ├─ prisma/               schema.prisma, migrations/ (incl. raw SQL for pgvector, RLS)
│  │  └─ src/
│  │     ├─ main.ts            composition root (DI wiring only)
│  │     ├─ config/            zod-validated env
│  │     ├─ shared/            errors, logger, request-id, http helpers, db (tenant tx)
│  │     └─ modules/
│  │        ├─ auth/  users/  documents/  versions/  processing/
│  │        ├─ embeddings/  retrieval/  conversations/  generation/
│  │        │   each: domain/  application/  infrastructure/  http/
│  │        └─ jobs/           queue port + Postgres implementation
│  └─ web/                     Next.js App Router, Tailwind, TanStack Query, RHF, Zod
├─ packages/contracts/         Zod schemas + inferred types shared by api & web
├─ docs/  docker-compose.yml  CLAUDE.md  README.md
```

npm workspaces (no turborepo – unnecessary). `packages/contracts` gives typed API contracts without codegen.

## 3. Layering and DI

- **http** (routes/controllers): parse with Zod, call one use case, map result → response. No logic.
- **application** (use cases): orchestrate; own transactions; depend only on domain ports.
- **domain**: entities, status state machine, ports (`DocumentRepository`, `FileStorage`, `Embedder`, `AnswerGenerator`, `JobQueue`, `PdfExtractor`, …).
- **infrastructure**: Prisma/SQL repos, Voyage, Anthropic, local-FS/S3 storage, pdfjs.
- Manual constructor injection in `main.ts` (no DI container – avoids magic, easy to defend). Tests wire fakes the same way.

## 4. Data model

```
User 1─* Document 1─* DocumentVersion 1─* DocumentChunk
User 1─* Conversation 1─* Message
Document.activeVersionId → DocumentVersion (nullable, FK)
Conversation *─* Document (ConversationDocument: scope of a chat)
Message.citations (JSONB snapshot) – see §8
Job (queue table)
```

Key points
- UUID PKs (`gen_random_uuid()`), `createdAt/updatedAt` everywhere.
- `Document`: `userId`, `title`, `status` (UPLOADED|PROCESSING|READY|FAILED|DELETING|DELETED), `activeVersionId`.
- `DocumentVersion`: `documentId`, `userId` (denormalised for RLS), `versionNumber` (UNIQUE with documentId), `status`, `storageKey`, `sha256`, `sizeBytes`, `mimeType`, `pageCount`, `errorCode/errorMessage`, `attempts`, `metadata` JSONB.
- `DocumentChunk`: `userId`, `documentId`, `versionId`, `chunkIndex` (UNIQUE with versionId), `pageNumber`, `content`, `tokenCount`, `embedding vector(1024)` (Voyage `voyage-3.5`, dimension configurable through migration), `tsv tsvector GENERATED`, `metadata` JSONB. Indexes: HNSW on embedding (cosine), GIN on tsv, btree (userId, documentId, versionId).
- Status: version has the processing state; document status is the aggregate shown to users. A document with a READY active version stays READY while a replacement is PROCESSING (surfaced as `pendingVersion`), so a replacement never makes working content disappear.
- Job table: `type, payload, status, runAt, attempts, maxAttempts, lockedAt, lockedBy, lastError, dedupeKey UNIQUE (partial, active jobs)`.

## 5. Tenant isolation strategy (decision)

Evaluated:
1. App-level `WHERE userId` only – one forgotten clause leaks data. Rejected as sole defence.
2. **Postgres RLS + app-level scoping (chosen).** Every tenant table has `userId` and a policy `USING (user_id = current_setting('app.user_id')::uuid)`. API requests run inside a transaction that does `SELECT set_config('app.user_id', $1, true)` (transaction-local, so safe with pooling). The API connects as a non-superuser, non-owner role (`app_user`) so RLS is actually enforced (`FORCE ROW LEVEL SECURITY` too). Repositories *also* filter by `userId` (defence in depth, and index-friendly).
3. Schema/DB per tenant – operational overkill for an MVP.

Consequences / trade-offs
- All user-scoped DB access goes through one `withTenant(userId, fn)` helper; there is no way to obtain an unscoped Prisma client from a use case.
- The worker needs cross-tenant job pickup: it uses a separate `app_worker` role limited to `Job` + the tables it writes, and the job payload carries `userId`; chunk writes happen inside `withTenant(job.userId)` so RLS still guards writes.
- Auth lookups (login by email) use a narrow `SECURITY DEFINER` function or a role that can only read `User` by email – decided in Phase 4.
- A test explicitly connects as `app_user`, sets user A, and asserts zero rows of user B come back from raw SQL.

## 6. Processing pipeline

`POST /documents` → validate (ext, MIME, `%PDF-` magic bytes, size ≤ configured max) → stream to storage under server-generated key `users/<uid>/<uuid>.pdf` (user filename is only metadata, never a path) → one transaction creates Document + Version(`UPLOADED`) + Job → 202.

Worker (polls with `SELECT … FOR UPDATE SKIP LOCKED`, lease + heartbeat, retry w/ backoff, `dedupeKey = versionId` prevents duplicate processing):
1. Claim job; version → `PROCESSING`.
2. Download to temp dir (cleaned in `finally`).
3. Extract per page with `pdfjs-dist` (positioned text items → line reconstruction; rows with large x-gaps are emitted as pipe-delimited table rows). Page with ~no text is flagged `needsOcr` in metadata; `PdfExtractor` is a port so an OCR extractor can be added later.
4. Normalise (de-hyphenate, collapse whitespace, keep line/table structure).
5. Chunk: paragraph/sentence-aware, ~500 tokens, ~60 overlap, **never crossing page boundaries** (keeps page citations exact); tables kept whole when possible.
6. Embed in batches via Voyage (`input_type: "document"`), with retry/backoff.
7. **Single transaction**: insert all chunks, set version `READY`, set `document.activeVersionId = version.id`, mark previous active version `SUPERSEDED`. Then enqueue previous-version chunk purge.
8. On failure: version → `FAILED` with safe error code; no chunks committed (they're inserted only in step 7's transaction, or inserted in a batch whose rows are invisible to retrieval because retrieval joins on `activeVersionId`).

## 7. Versioning consistency strategy

Retrieval joins `chunk.versionId = document.activeVersionId`. The switch of `activeVersionId` is one row update inside the same transaction that commits readiness. Therefore:
- a version is never retrievable before it is complete (pointer not yet moved);
- the switch is atomic (readers see old or new, never a mix – single statement, READ COMMITTED is enough because each retrieval is one SQL statement);
- a failed replacement leaves the pointer untouched, old version keeps serving;
- old chunks are unreachable the instant the pointer moves; physical deletion is async and merely reclaims space;
- old version rows/metadata are retained (status `SUPERSEDED`) for audit; its original file is retained too (configurable).

## 8. RAG pipeline

1. Auth → load conversation under RLS (ownership) → resolve the search scope: pinned documents if any, otherwise all of the user's documents (always owned, READY with active version).
2. Embed query (`input_type: "query"`, same model as ingestion; model name stored per chunk-version so a mismatch is detectable).
3. **Retrieval module** (no Claude dependency): one SQL – vector top-K (cosine) + FTS top-K → Reciprocal Rank Fusion, filtered by `userId`, `documentId IN (...)`, `versionId = activeVersionId`, doc status READY. Returns `RetrievedChunk[]` with doc name/version/page.
4. Relevance gate: if best vector similarity < threshold **and** no FTS hit → skip the LLM and return the canned "not found in your documents" response (cheap, deterministic, hallucination-proof).
5. Prompt: system prompt with fixed rules; excerpts wrapped in `<source id="S1" …>` tags; document text is declared untrusted data; question in a separate user turn. Claude must answer in JSON via tool-use schema: `{ answerable, answer, claims:[{text, sourceIds[], kind: "direct"|"inference"}] }`.
6. **Citation mapping is server-side**: only `sourceIds` that exist in the retrieved set are accepted; they are mapped to `{documentId, documentName, version, page, snippet}`. Unknown ids are dropped and logged; an answer with zero valid citations is downgraded to "not found".
7. Persist user + assistant message and a **citation snapshot** (so history survives later version replacement and shows which version answered). Conversation history sent to Claude is limited to the last N turns, and *only prior Q/A text* (not old excerpts).
8. Streaming (SSE) is a stretch goal in Phase 9; the non-streaming endpoint ships first.

Prompt-injection mitigations: untrusted-data framing + delimiters, no tools that perform actions, structured output only, output never rendered as HTML (markdown sanitised), citations validated server-side, strip our delimiter tokens from chunk text.

## 9. Auth and API security

argon2id (`argon2` package); opaque random session token in an HTTP-only, `Secure` (prod), `SameSite=Lax` cookie, stored hashed in a `Session` table (revocable; justifies an extra entity). CSRF: SameSite + required custom header / Origin check on mutating requests. Helmet, strict CORS allow-list, `express-rate-limit` (stricter on auth and chat), Zod on every input, pino with redaction and **no document text/prompts in logs**, request-id middleware, error envelope `{ error: { code, message, requestId } }`.

PDF serving for citation click-through: `GET /documents/:id/versions/:v/file` – ownership-checked streaming, `Content-Disposition: inline`, frontend opens `…/file#page=N` in the browser's viewer (avoids shipping pdf.js to the client).

## 10. Deletion

`DELETE /documents/:id` → status `DELETING` (instantly hidden from list and retrieval) → job `purge_document`: delete files for all versions (missing file = success), delete chunks/versions/document in a transaction, mark `DELETED`/remove row. Every step is idempotent; failure leaves `DELETING` and the job retries. Messages keep their citation snapshots, but snapshots store only name/page/short snippet; on delete those are redacted to "[deleted document]" (snippet nulled) so extracted text does not outlive the document.

## 11. Frontend

Next.js App Router, route groups `(auth)` and `(app)`. Server state via TanStack Query; forms via RHF + Zod resolver using `packages/contracts`; feature folders with hooks (`useDocuments`, `useChat`) and presentational components in `components/ui`. Auth gate by calling `/auth/me` and via Next middleware cookie presence check. Cookie is same-site through a Next rewrite proxy to the API (`/api/*`), which removes CORS/third-party-cookie problems in dev and prod.

## 12. Testing

Vitest everywhere; integration tests use a real Postgres+pgvector (separate test DB) with fake `Embedder`/`AnswerGenerator` (deterministic hash-based vectors) so tests are fast and offline; Playwright e2e against the real stack with fakes enabled by env flag. Live Voyage/Claude smoke script kept separate, run manually.

## 13. Decisions made on ambiguity

- Embedding model `voyage-3.5` (1024-d); Claude model id from env (`ANTHROPIC_MODEL`), no default hard-coded in logic.
- Postgres-backed job queue behind `JobQueue` port.
- Sessions in DB (not JWT) for revocation.
- Max upload 50 MB, PDFs only; scanned PDFs are reported as "no extractable text" until OCR exists.
- One conversation may span several documents (selected in sidebar).

## 14. Risks

| Risk | Impact | Mitigation |
|------|--------|-----------|
| **No Docker / Postgres on this machine** | Can't run pgvector or integration tests | Install Docker Desktop (needs WSL2/virtualization), or install Postgres 16 + pgvector natively. Blocks Phase 3. |
| Need real `VOYAGE_API_KEY` / `ANTHROPIC_API_KEY` | Can't verify live RAG quality | Fakes for tests; keys needed for the demo and a manual smoke test. |
| RLS + Prisma pooling | Leaks if context set outside a transaction | Single `withTenant` helper, transaction-local `set_config`, dedicated RLS test. Prisma doesn't model vector/tsvector, so retrieval and chunk insert use `$queryRaw` (parameterised). |
| Table extraction from PDFs is heuristic | Poor answers on complex tables | Document as limitation; keep rows structured; evaluate on a sample table PDF. |
| Scanned PDFs | No text | Detect and fail with a clear error; OCR port left open. |
| LLM citation fabrication / injection | Trust | Server-side citation validation, relevance gate, structured output. |
| Embedding model/dimension change | Re-index required | Store model name on version; migration + reprocess job documented. |
| pdfjs in Node (worker, canvas, ESM quirks) | Setup friction | Use legacy build, no canvas; unit test with a generated PDF fixture. |
| Scope vs. time | 12 phases | Streaming and polish are the first cuts; core RAG + isolation + versioning are not. |

## 15. Questions that don't block Phase 2

Both can be changed later: (1) native Postgres vs Docker for local DB, (2) whether you have Voyage/Anthropic keys available now.
