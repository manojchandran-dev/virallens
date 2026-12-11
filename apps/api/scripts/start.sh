#!/bin/sh
# Container entrypoint. Validates configuration (naming the variable, never printing its value), then:
#   1) migrate as the database owner (MIGRATE_DATABASE_URL, falling back to DATABASE_URL)
#   2) optionally set the app_user password (APP_DB_PASSWORD)
#   3) start the API with DATABASE_URL, which MUST be the restricted app_user connection (RLS enforced)

for v in DATABASE_URL WEB_ORIGIN; do
  if [ -z "$(printenv "$v")" ]; then
    echo "FATAL: environment variable $v is not set on this service (Render > Environment)" >&2
    exit 1
  fi
done

for v in DATABASE_URL MIGRATE_DATABASE_URL; do
  val="$(printenv "$v")"
  [ -z "$val" ] && continue
  case "$val" in
    postgres://* | postgresql://*) ;;
    *)
      echo "FATAL: $v must start with postgresql:// . Paste only the value (no quotes, no spaces, no 'KEY=' in front, no 'psql' command)." >&2
      exit 1
      ;;
  esac
done

export MIGRATE_DATABASE_URL="${MIGRATE_DATABASE_URL:-$DATABASE_URL}"
DATABASE_URL="$MIGRATE_DATABASE_URL" npx prisma migrate deploy || exit 1
if [ -n "$APP_DB_PASSWORD" ]; then npx tsx scripts/bootstrap-db.ts || exit 1; fi
exec npx tsx src/main.ts
