FROM node:24-alpine

WORKDIR /app

# pnpm (the org's package manager) is pinned by package.json "packageManager"
# and activated through corepack at build time, so nothing is downloaded at
# runtime. It installs the sidecar's own dependency (esbuild) here and, at
# runtime, preview packages into the cache volume.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
COPY package.json pnpm-lock.yaml ./
RUN corepack enable \
  && corepack install -g "$(node -p "require('./package.json').packageManager")" \
  && pnpm install --prod --frozen-lockfile

COPY modules.ts server.ts ./

ENV MDE_MODULE_SIDECAR_INTERNAL_PORT=15290
ENV MDE_MODULE_CACHE_DIR=/cache

EXPOSE 15290

CMD ["node", "server.ts"]
