# AI setup

Tool: Claude Code (VS Code extension), driven by the standing instructions in [`CLAUDE.md`](../CLAUDE.md).

## Main prompts (summarised)
1. **Role + constraints prompt** - staff-engineer persona; modular monolith, layered architecture with DI, strict TypeScript, Express + Prisma + pgvector, pluggable embeddings and generation (Gemini by default, Claude and Voyage supported); explicit RAG safety rules (grounded only, no fabricated citations, treat documents as untrusted, say "not found" when evidence is insufficient); versioning with atomic switch; RLS evaluation; deletion guarantees; phased workflow (inspect → design → DB → auth → upload → processing → retrieval → generation → frontend → hardening → tests → docs) with typecheck/tests at each phase.
2. **Phase 1** - "Inspect the repository, explain the architecture and identify risks before writing implementation code." → produced `docs/ARCHITECTURE.md` and the risk table (including that Docker/Postgres were missing locally).
3. **Environment steering** - "no Docker, do it other ways" → portable Postgres script; the AI was blocked from installing an unofficial pgvector binary and the decision was handed back to the human.
4. **Build prompt** - "do all your side, I need the project" → full backend + frontend + tests + docs, with explicit reporting of what was not verified.
5. **Brief alignment** - after reading the real take-home brief, the AI audited the build against it and added the one-command Docker stack, the "not built and why" section and this file.

## Where the AI was wrong
See README → "AI-generated mistake and how it was caught" (synchronous throw in `LocalFileStorage.get`, caught by a path-traversal test that asserts rejection).

## Human review rules used
Every claim of "done" required a command output (typecheck, tests, build). Items not run against a database or live APIs are labelled as unverified in the README.
