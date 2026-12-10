# ViralLens - project instructions for Claude Code

Multi-tenant "chat with your PDFs" app. Modular monolith: `apps/api` (Express + Prisma + pgvector), `apps/web` (Next.js App Router), `packages/contracts` (shared Zod schemas/types). Read `docs/ARCHITECTURE.md` before changing design.

## Commands
- Typecheck: `npm run typecheck` (api, web, contracts; strict TS)
- Unit tests: `npm test -w @virallens/api -- tests/unit`
- Integration tests need Postgres+pgvector: set `TEST_DATABASE_URL` (app_user) and `TEST_ADMIN_DATABASE_URL` (owner), run `npm run test:integration -w @virallens/api`. They skip when unset - a skip is NOT a pass.
- Migrations: `DATABASE_URL=<owner url> npx prisma migrate deploy` in `apps/api`, then `scripts/db-setup.sql` to set the `app_user` password.

## Non-negotiable invariants
1. Tenant data is only accessed through `Database.withTenant(userId, ...)`. Never use `db.system` / `db.prisma` for tenant tables. RLS is the backstop; still filter by `userId`.
2. The API connects as `app_user` (no BYPASSRLS, not owner). Never point the app at an owner/superuser URL.
3. Retrieval only returns chunks where `chunk.versionId = document.activeVersionId` and document `READY`. Don't weaken `retrievalService.ts`.
4. Version activation (chunks -> READY -> active pointer switch -> old chunks removed) stays in ONE transaction (`ProcessingService.activate`).
5. Citations are derived server-side from retrieved sources (`generation/citations.ts`); never trust model-provided ids/pages.
6. Never log document text, prompts, questions, passwords or tokens.
7. Retrieved text is untrusted: keep the delimiter/sanitising logic in `generation/prompt.ts`.
8. Deletion/purge and job handlers must be idempotent.
9. No business logic in controllers (`http/routes.ts`) or React components; use services and hooks.
10. `AI_PROVIDER=fake` is dev/test only and must be refused in production (enforced in `config/env.ts`).

## Conventions
- Errors: throw `AppError` via `Errors.*`; responses `{ error: { code, message, requestId } }`; success `{ data }` or `{ data, pagination }`.
- New env vars: add to the Zod schema in `config/env.ts` and `.env.example`.
- New external service: define a port in the module, implement in infrastructure, wire in `container.ts`, provide a fake for tests.
