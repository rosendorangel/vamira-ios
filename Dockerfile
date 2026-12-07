FROM node:22-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --workspaces --include-workspace-root
COPY . .
RUN npm run build --workspace web

FROM node:22-slim
# Fonts are needed to render text in generated PDFs and demo documents.
RUN apt-get update && apt-get install -y --no-install-recommends fontconfig fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production PORT=8787 VAMIRA_DATA_DIR=/data COOKIE_SECURE=true MALLOC_ARENA_MAX=2
COPY --from=base /app /app
VOLUME /data
EXPOSE 8787
WORKDIR /app/server
CMD ["npx", "tsx", "src/index.ts"]
