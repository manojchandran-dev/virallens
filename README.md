# ViralLens – Chat With Your Documents

Multi-user AI document intelligence: sign up, upload PDFs, ask natural-language questions, get answers grounded **only** in your documents, with citations (document, version, page) that open the original PDF at that page.

> **Verification status (read this first)**
> | Area | Status |
> |---|---|
> | TypeScript strict typecheck (api, web, contracts) | ✅ passing |
> | API unit tests (40: chunking, normalisation, PDF extraction, citation mapping, prompt-injection hardening, upload validation, path traversal, env validation, evidence gate) | ✅ passing |
> | Next.js production build (9 routes), no secrets in client bundle | ✅ passing |
> | DB integration tests (19: auth, upload/processing, cross-user isolation, raw-SQL RLS, chat, versioning, failed replacement, deletion) | ✅ passing against real PostgreSQL 17 + pgvector 0.8.7 (Neon branch), with fake AI providers |
> | SQL migrations, RLS, hybrid-retrieval SQL, job queue | ✅ executed on Neon; the first real run found and fixed a `make_interval` type bug and slow per-row chunk inserts |
> | Manual smoke test through the web proxy (register → upload → READY → cited answer → cross-user 404) | ✅ with `AI_PROVIDER=fake` |
> | Live Gemini embeddings + answers | ✅ tested manually: table question answered correctly with page citation, missing info → "not found", prompt-injection text in the PDF ignored (8–12 s/answer on free tier) |
> | Live Voyage / Claude calls | ⚠️ implemented but not exercised (no paid keys supplied) |
> | Browser end-to-end (Playwright) | ❌ not implemented; the API-level integration flow covers the same scenario |

## Quick start (one command)

```bash
cp .env.example .env        # AI_PROVIDER=gemini + free GEMINI_API_KEY (aistudio.google.com), or live + ANTHROPIC/VOYAGE keys, or fake (offline, not real answers)
docker compose up --build   # Postgres+pgvector, migrations, API, web  ->  http://localhost:3000
```
Sign up, upload a PDF, wait for "Ready", then start a chat. The API container runs migrations as the DB owner, sets the restricted `app_user` password, then serves as `app_user` so Row-Level Security is active. Secrets only come from your local `.env` (git-ignored). The Docker files have **not been run yet** (no Docker on the authoring machine); manual setup is further below.

## Architecture

```mermaid
flowchart LR
  Browser -->|same-origin /api proxy, HTTP-only cookie| Next[Next.js web]
  Next --> API[Express API]
  subgraph API monolith
    HTTP[routes + middleware] --> UC[application services]
    UC --> Ports[(ports: storage, queue, embedder, generator, extractor)]
    Worker[job worker] --> UC
  end
  Ports --> PG[(PostgreSQL + pgvector + RLS)]
  Ports --> FS[(Local FS / S3-compatible later)]
  Ports --> Voyage[Voyage AI embeddings]
  Ports --> Claude[Anthropic Claude]
```

Layers per module: `http` (routes) → application services → domain ports → infrastructure adapters. Concrete implementations are chosen only in [`container.ts`](apps/api/src/container.ts). Full design and decisions: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Technology choices
| Concern | Choice | Why |
|---|---|---|
| API | Express + TypeScript strict, Zod, pino | Required stack; thin controllers, typed validation, structured logs |
| DB | PostgreSQL + Prisma + pgvector | One store for relational data, vectors and full-text; RLS for isolation |
| Retrieval | cosine vector + FTS fused with RRF | Handles semantic and exact-term questions |
| Embeddings | Voyage `voyage-3.5` or Gemini `gemini-embedding-001`, both 1024-d | Provider chosen by `AI_PROVIDER`; chunks record their embedding model and retrieval only uses chunks from the current model |
| LLM | Claude via forced tool call, or Gemini (`gemini-3.5-flash-lite`) via JSON schema output | Structured output both ways; Gemini has a free tier so reviewers need no paid key |
| PDF | `pdfjs-dist` (positioned text → lines, column gaps → pipe tables) | Page-aware; port allows OCR extractor later |
| Jobs | Postgres queue (`FOR UPDATE SKIP LOCKED`, retries, dedupe key) behind `JobQueue` | No extra infra; swappable for BullMQ |
| Web | Next.js App Router, Tailwind 4, TanStack Query, React Hook Form + Zod | Required stack |
| Auth | argon2id, opaque random session token (hash stored), HTTP-only SameSite=Lax cookie | Revocable sessions |

## Folder structure
```
apps/api/            Express API (modular monolith)
  prisma/            schema.prisma + migrations (0002 holds pgvector indexes, RLS, role grants)
  src/modules/       auth, documents, processing, embeddings, retrieval, generation, conversations, jobs
  src/http/          middleware + routes      src/shared/  db (withTenant), storage, errors, logger
  tests/unit | integration | helpers
apps/web/            Next.js app (src/app routes, src/features hooks, src/components)
packages/contracts/  Zod schemas + DTO types shared by api and web
docs/                ARCHITECTURE.md, DEMO_SCRIPT.md
scripts/             db-setup.sql, setup-local-postgres.ps1
```

## Database schema
`User`, `Session`, `Document`, `DocumentVersion`, `DocumentChunk`, `Conversation`, `ConversationDocument`, `Message`, `Job` (extras justified: sessions = revocable auth, conversation↔document scope, job queue). UUID PKs, `createdAt/updatedAt`, FKs with cascade, `userId` on every tenant table.
- `Document.activeVersionId` (unique FK) is the **only** pointer retrieval trusts.
- `DocumentChunk(versionId, chunkIndex)` unique; `embedding vector(1024)` with HNSW cosine index; GIN full-text index on `content`; page ≥ 1 check.
- Partial unique index on `Job(dedupeKey)` for active jobs → no duplicate processing.
- Trigger ensures a document's active version belongs to it.
- Message `citations` is a JSON **snapshot** so history survives replacement; redacted on delete.

## Tenant isolation (decision)
Defence in depth: (1) every query filters by `userId`; (2) **PostgreSQL RLS** on Document, DocumentVersion, DocumentChunk, Conversation, ConversationDocument, Message with `FORCE ROW LEVEL SECURITY`; the API connects as `app_user` (not owner, no BYPASSRLS) and each request runs in a transaction that sets `app.user_id` via `set_config(..., true)` (transaction-local → safe with pooling, fails closed when unset). `User`/`Session` (needed pre-auth) and `Job` (cross-tenant worker) have no RLS and carry no tenant content; job handlers re-enter `withTenant(job.userId)`. Rejected: app-level filtering only (one missed WHERE leaks), schema-per-tenant (operational overkill).

## RAG pipeline
1. Authenticate; load conversation under RLS (ownership). 2. Embed query (same model as documents). 3. Hybrid retrieval in one SQL statement, scoped to user, the conversation's pinned documents (none pinned = all of the user's documents, resolved on every question), `READY` status and `chunk.versionId = document.activeVersionId`. 4. **Evidence gate**: no semantic/keyword evidence → canned "not found" answer, LLM not called. 5. Prompt: fixed system rules; excerpts in `<source id="S1" document=… page=…>` tags declared untrusted; delimiter tokens stripped from text; question separate. 6. Claude must call `submit_answer` (`answerable`, `answer` with `[S#]` markers, `sources_used`); inference sentences must be prefixed "Inference:". 7. **Server-side citation mapping**: unknown ids dropped, an answer without valid citations is downgraded to not-found. 8. Persist both messages + citation snapshot.

## Document versioning & consistency
New upload = new `DocumentVersion`, processed independently. Chunks are inserted and the version is made `READY` **in the same transaction** that flips `Document.activeVersionId` (row-locked) and marks the previous version `SUPERSEDED` and removes its chunks. Before commit the old version keeps serving (new chunks are unreachable because retrieval joins on the pointer); after commit only the new one is visible; rollback/failure leaves the old version untouched (`FAILED` replacement shows as `pendingVersion`). One in-flight version per document (409 otherwise). Old version rows/files are kept for audit.

## Deletion
`DELETE` sets `DELETING` (hidden from list, chat, retrieval immediately) and queues `purge_document`: delete files (missing = ok) → redact chat citation snapshots → delete rows (cascade versions, chunks, links). Idempotent and retried up to 8×; deleting an unknown/foreign id is a silent no-op.

## Setup
Prereqs: Node 22+, PostgreSQL 16+ with pgvector, (optional) Voyage + Anthropic API keys.

```bash
npm install
# 1. database - choose one
docker compose up -d                                     # Docker
powershell -ExecutionPolicy Bypass -File scripts/setup-local-postgres.ps1   # Windows, no Docker/admin (review script first)
# 2. migrate as owner, then set the app role password
cd apps/api
DATABASE_URL=postgresql://postgres:postgres@localhost:5433/virallens npx prisma migrate deploy
psql -h localhost -p 5433 -U postgres -d virallens -v app_pw="'choose-a-password'" -f ../../scripts/db-setup.sql
cp .env.example .env     # set DATABASE_URL to the app_user URL + API keys (or AI_PROVIDER=fake)
cp ../web/.env.example ../web/.env.local
# 3. run
npm run dev:api          # http://localhost:4000  (worker runs in-process)
npm run dev:web          # http://localhost:3000
```
Windows PowerShell: set env vars with `$env:DATABASE_URL="..."` instead of the inline `VAR=value` form.

### Environment variables (`apps/api/.env`)
`DATABASE_URL` (app_user), `WEB_ORIGIN`, `PORT`, `SESSION_TTL_HOURS`, `COOKIE_SECURE`, `STORAGE_LOCAL_DIR`, `MAX_UPLOAD_MB`, `AI_PROVIDER` (`live`|`fake`), `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `VOYAGE_API_KEY`, `VOYAGE_MODEL`, `RETRIEVAL_TOP_K`, `RETRIEVAL_MIN_SIMILARITY`, `WORKER_ENABLED`, `LOG_LEVEL`. Validated at startup ([`env.ts`](apps/api/src/config/env.ts)); web: `API_URL` (server-side proxy target only). Keys exist only on the API server.

## Tests
```bash
npm run typecheck
npm test -w @virallens/api -- tests/unit
# integration (needs DB): create a separate test database, migrate it, then
TEST_DATABASE_URL=postgresql://app_user:...@localhost:5433/virallens_test \
TEST_ADMIN_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/virallens_test \
npm run test:integration -w @virallens/api
```

## Security decisions
argon2id; session tokens random, only SHA-256 stored; HTTP-only + SameSite=Lax (+Secure in prod) cookie; Origin check on unsafe methods; Helmet; CORS allow-list; rate limits on auth/chat/upload; Zod on all input; upload checks extension + MIME + `%PDF-` magic + size, server-generated storage keys, path-traversal guard; parameterised SQL only (`$queryRaw` tagged templates); prompt-injection mitigations above; safe error envelope with request id; logs carry ids/codes only; `fake` AI refused in production.

## What I chose not to build (and why)
- **OCR for scanned PDFs** – needs a heavier pipeline and cost model. Scans fail loudly (`NO_EXTRACTABLE_TEXT`) instead of silently indexing nothing, which would yield confident wrong "not found" answers. The extractor is a port for adding OCR.
- **Streaming answers** – the answer is validated (citations mapped, downgrade-to-not-found) *before* it is shown; streaming unvalidated text conflicts with "a wrong answer is worse than no answer".
- **Sharing/teams, non-PDF formats, folders** – out of scope for a private single-user first version.
- **S3 adapter, BullMQ, per-user quotas** – ports exist; local disk + Postgres queue keep it runnable with one command.
- **Reranker / query rewriting** – better recall, but more latency and another failure mode; hybrid search plus an evidence gate is the simplest defensible baseline.
- **Browser E2E suite** – API integration tests cover the same journey; time went to isolation and versioning correctness.

## Known limitations
- **Switching embedding provider requires re-uploading documents** (vectors from different models are incomparable; retrieval ignores chunks from other models rather than returning garbage).
- Free-tier Gemini is rate-limited and occasionally overloaded; the generator retries transient failures, but a busy period can still return a "try again" error.
- **No OCR**: scanned PDFs fail with `NO_EXTRACTABLE_TEXT` (extractor is a port; OCR is the planned extension).
- Table extraction is heuristic (column gaps), no ruling-line detection; complex/merged tables degrade.
- Uploads are buffered in memory (≤50 MB) – streaming to disk/S3 would be needed for larger files.
- Only local-disk storage is implemented; the `FileStorage` port is S3-ready but no S3 adapter exists.
- Non-streaming answers (no SSE yet). Retrieval does an exact filtered scan (correct, fine for per-user volumes); HNSW helps only for unfiltered scale.
- Worker runs in the API process by default; no per-user quota.
- Replacing a document keeps the old PDF file but deletes its chunks (history shows old citations; click opens the retained file).

## Deploying
The app is two deployables, so it cannot live entirely on a serverless host:
1. **Web (Vercel).** Import the GitHub repo, set **Root Directory** to `apps/web` (leave "Include source files outside of the Root Directory" on, because `packages/contracts` is a workspace), framework preset Next.js. Environment variable: `API_URL` = the public URL of the API (the `/api/*` rewrite in `next.config.ts` proxies to it, which keeps the session cookie first-party).
2. **API (Render / Railway / Fly.io, a long-running Node service).** `render.yaml` is a ready Render Blueprint (Docker, one instance, 5 GB disk at `/data/storage`, region matching Neon); fill in `DATABASE_URL` (app_user), `MIGRATE_DATABASE_URL` (owner), `WEB_ORIGIN` and the AI key in the dashboard. Generic notes: Build `npm ci`, start `npx tsx apps/api/src/main.ts` (or use the root `Dockerfile`). It needs a **persistent disk** mounted at `STORAGE_LOCAL_DIR` (uploaded PDFs) and runs the processing worker in-process, so run **one instance**. Set `NODE_ENV=production`, `WEB_ORIGIN` = the Vercel URL, `DATABASE_URL` = the restricted `app_user` connection string, and the AI keys (never in the repo). Put the API in the same region as the database.
3. Known limit: Vercel caps proxied request bodies at a few MB, so uploads near 50 MB may fail through the Vercel rewrite; point the browser at the API origin directly or host the web app on the same service if that matters.

## Trade-offs
Postgres queue over BullMQ (no Redis, at-least-once, polling latency); sessions in DB over JWT (revocation vs. one extra lookup); RLS adds a transaction per request; Prisma needs raw SQL for vector/FTS.

## Biggest risks
1. Unverified-against-DB SQL (first run may need fixes) – integration tests are the first thing to run. 2. Retrieval quality on tables/scans. 3. Prompt-injection can never be zero-risk; mitigations reduce impact (no tools, validated citations). 4. Embedding-model change requires re-indexing (model name stored per version). 5. Unofficial Windows pgvector build for local dev only.

## AI-generated mistake and how it was caught
While generating `LocalFileStorage`, the AI wrote `get(key)` as a non-`async` method returning `readFile(this.resolve(key))`. `resolve()` throws synchronously on an invalid key, so callers using `await`/`.catch` or `expect(...).rejects` would see a synchronous throw instead of a rejected promise – a bug in the very path-traversal guard. A unit test that asserts traversal keys **reject** failed immediately; the fix was making `get` `async`. Lesson: test the failure paths of security controls, not only the happy path. (The same test run also exposed two wrong expectations in the AI's own tests – a similarity threshold and unrealistic PDF word-gap fixture – which were corrected rather than loosening the code.)

## AI setup
[CLAUDE.md](CLAUDE.md) holds the standing project instructions; [docs/AI_SETUP.md](docs/AI_SETUP.md) lists the main prompts used. The one case where the AI was wrong is documented above.

## Demo
See [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).
