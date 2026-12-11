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
# Entrypoint validates the config, migrates as the owner, then starts the API as the restricted app_user (see apps/api/scripts/start.sh)
CMD ["sh", "scripts/start.sh"]
