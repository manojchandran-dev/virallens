# API image (kept at the repo root so Render, Railway and Fly find it with default settings). The web app has its own: apps/web/Dockerfile.
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/contracts packages/contracts
COPY apps/api apps/api
COPY apps/web/package.json apps/web/package.json
RUN npm ci
RUN npx prisma generate --schema apps/api/prisma/schema.prisma
WORKDIR /app/apps/api
EXPOSE 4000
# 1) migrate as the DB owner (MIGRATE_DATABASE_URL, falls back to DATABASE_URL)
# 2) optionally set the app_user password (APP_DB_PASSWORD) 3) start the API with DATABASE_URL, which MUST be the restricted app_user URL (RLS enforced)
CMD ["sh", "-c", "for v in DATABASE_URL WEB_ORIGIN; do [ -n \"$(printenv $v)\" ] || { echo \"FATAL: environment variable $v is not set on this service (Render > Environment)\" >&2; exit 1; }; done; export MIGRATE_DATABASE_URL=\"${MIGRATE_DATABASE_URL:-$DATABASE_URL}\" && DATABASE_URL=\"$MIGRATE_DATABASE_URL\" npx prisma migrate deploy && { [ -z \"$APP_DB_PASSWORD\" ] || npx tsx scripts/bootstrap-db.ts; } && exec npx tsx src/main.ts"]
