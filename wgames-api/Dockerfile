# Built from the repository root: docker build -f wgames-api/Dockerfile .
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY wgames-shared/package.json wgames-shared/
COPY wgames-api/package.json wgames-api/
COPY wgames-web/package.json wgames-web/
RUN npm ci --workspace wgames-api --omit=dev --ignore-scripts

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules node_modules
COPY package.json ./
COPY wgames-shared wgames-shared
COPY wgames-api wgames-api
USER node
WORKDIR /app/wgames-api
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
  CMD wget -qO /dev/null http://127.0.0.1:8080/api/v1/games || exit 1
# The word lists are loaded on every start: it is idempotent and takes a few seconds.
CMD ["sh", "-c", "node --import tsx scripts/import-words.ts && exec node --import tsx index.ts"]
