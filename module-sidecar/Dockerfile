FROM node:24-alpine

WORKDIR /app

# esbuild is the only dependency; npm (bundled with node) installs preview
# packages into the cache volume at runtime.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY modules.ts server.ts ./

ENV MDE_MODULE_SIDECAR_INTERNAL_PORT=15290
ENV MDE_MODULE_CACHE_DIR=/cache

EXPOSE 15290

CMD ["node", "server.ts"]
