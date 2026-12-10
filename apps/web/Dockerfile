FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/contracts packages/contracts
COPY apps/web apps/web
COPY apps/api/package.json apps/api/package.json
RUN npm ci
# API_URL is baked into the Next.js rewrite at build time.
ARG API_URL=http://api:4000
ENV API_URL=$API_URL
RUN npm run build -w @virallens/web
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000"]
