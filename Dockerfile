# Musée 2046 — image de production multi-étapes
# Étape 1 : dépendances et build (outils de compilation seulement ici, pour better-sqlite3)
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
ARG RELEASE=docker
ENV RELEASE=${RELEASE}
RUN npm run build && npm prune --omit=dev

# Étape 2 : exécution, sans compilateur, utilisateur non root
FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    PORT=4321 \
    HOST=0.0.0.0 \
    DATABASE_PATH=/app/data/musee.db \
    LOG_DIR=/app/logs
WORKDIR /app
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/server.mjs ./
COPY --from=build --chown=node:node /app/db ./db
COPY --from=build --chown=node:node /app/scripts ./scripts
COPY --from=build --chown=node:node /app/src/lib ./src/lib
COPY --from=build --chown=node:node /app/src/data ./src/data
RUN mkdir -p data logs && chown node:node data logs
USER node
EXPOSE 4321
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:4321/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--max-old-space-size=128", "server.mjs"]
