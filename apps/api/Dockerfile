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
# migrate (owner) -> set app_user password -> start API (connects as app_user, RLS enforced)
CMD ["sh", "-c", "npx prisma migrate deploy && npx tsx scripts/bootstrap-db.ts && npx tsx src/main.ts"]
