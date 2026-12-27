# syntax=docker/dockerfile:1.7
FROM node:22.14.0-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates wget && rm -rf /var/lib/apt/lists/*

FROM base AS builder
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund
COPY nest-cli.json tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run prisma:generate && npm run build

FROM builder AS migrator
USER node
CMD ["npm", "run", "prisma:migrate:deploy"]

FROM builder AS production-deps
RUN npm prune --omit=dev --no-audit --no-fund

FROM base AS runtime
ENV NODE_ENV=production
COPY --chown=node:node --from=production-deps /app/node_modules ./node_modules
COPY --chown=node:node --from=builder /app/dist ./dist
COPY --chown=node:node package.json ./
RUN mkdir -p /var/lib/bargonj/storage && chown -R node:node /var/lib/bargonj
USER node
EXPOSE 4000
HEALTHCHECK --interval=20s --timeout=5s --start-period=30s --retries=3 CMD wget -qO- http://127.0.0.1:4000/api/v1/health/ready || exit 1
CMD ["node", "dist/main.js"]
