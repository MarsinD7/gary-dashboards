# Only the hash-verified deployment bundle is passed to docker build.
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS runtime
WORKDIR /app
ENV NODE_ENV=production

FROM runtime AS dependencies
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund --fetch-retries=2

FROM runtime
COPY --from=dependencies /app/node_modules ./node_modules
COPY --chown=node:node package.json catalog-index.json *.mjs ./
USER node
CMD ["node", "server.mjs"]
