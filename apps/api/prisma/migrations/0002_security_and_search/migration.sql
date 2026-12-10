-- Search indexes ---------------------------------------------------------
CREATE INDEX "DocumentChunk_embedding_hnsw" ON "DocumentChunk" USING hnsw ("embedding" vector_cosine_ops);
CREATE INDEX "DocumentChunk_content_fts" ON "DocumentChunk" USING gin (to_tsvector('english', "content"));

-- Integrity constraints --------------------------------------------------
ALTER TABLE "DocumentChunk" ADD CONSTRAINT "DocumentChunk_page_positive" CHECK ("pageNumber" >= 1);
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_number_positive" CHECK ("versionNumber" >= 1);
-- At most one active (pending/running) job per dedupe key => no duplicate processing.
CREATE UNIQUE INDEX "Job_dedupe_active" ON "Job" ("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "status" IN ('PENDING', 'RUNNING');
-- A document's active version must belong to that document.
CREATE OR REPLACE FUNCTION enforce_active_version_belongs() RETURNS trigger AS $$
BEGIN
  IF NEW."activeVersionId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "DocumentVersion" v WHERE v."id" = NEW."activeVersionId" AND v."documentId" = NEW."id"
  ) THEN
    RAISE EXCEPTION 'active version does not belong to document';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "Document_active_version_check" BEFORE INSERT OR UPDATE OF "activeVersionId" ON "Document"
  FOR EACH ROW EXECUTE FUNCTION enforce_active_version_belongs();

-- Application role (no superuser, no BYPASSRLS, not table owner) ---------
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
REVOKE ALL ON TABLE "_prisma_migrations" FROM app_user;

-- Row-Level Security -------------------------------------------------------
-- Tenant tables are only visible when app.user_id (set per transaction via
-- set_config(..., true)) equals the row owner. current_setting(..., true)
-- returns NULL when unset => no rows (fail closed).
-- User / Session / Job carry no tenant content and are used pre-auth or by the
-- worker, so they are intentionally excluded (see docs/ARCHITECTURE.md §5).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['Document','DocumentVersion','DocumentChunk','Conversation','ConversationDocument','Message']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING ("userId" = NULLIF(current_setting(''app.user_id'', true), '''')::uuid) WITH CHECK ("userId" = NULLIF(current_setting(''app.user_id'', true), '''')::uuid)',
      t);
  END LOOP;
END $$;
