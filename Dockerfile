# syntax=docker/dockerfile:1
# Requires BuildKit for the pnpm store cache mount below (default in Docker
# Desktop and compose v2; set DOCKER_BUILDKIT=1 if you ever build with a
# legacy builder, or the --mount flag is a parse error).

FROM node:24-alpine AS base

WORKDIR /app

# PNPM_HOME anchors the content-addressable store: `pnpm store path` resolves
# to $PNPM_HOME/store/v10, which is what the cache mount below targets.
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH

RUN corepack enable

# Only design-system/ui is copied, though pnpm-workspace.yaml also globs apps/*.
# That is deliberate: apps/tabbar-harness is a standalone Next.js harness the
# image does not serve, and pnpm treats a workspace glob matching nothing as an
# empty set rather than an error, so --frozen-lockfile is still satisfied.
# Copying its manifest here would pull Next.js into the image for nothing.
# Manifests only, before the source copy: this layer and the install below stay
# cached until a package.json / lockfile actually changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY design-system/ui/package.json design-system/ui/package.json
# Phosphor kit (@abmex/ui) is consumed as a packed tarball so the image build
# never reaches outside this context; repack from MDE_ABMEX_UI_PATH on a bump.
COPY vendor vendor

# BuildKit cache mount over the pnpm store. The store itself is NOT baked into
# the layer — it is reattached on each build — so a lockfile change re-links
# packages already in the cache instead of refetching them from the registry.
#
# Safe because the resulting /app/node_modules is self-contained: pnpm links
# package CONTENT out of the store into node_modules/.pnpm (hardlink, or a
# plain copy when the store is on a different filesystem, which a cache mount
# always is), and the per-package symlinks all point within /app/node_modules.
# Nothing at runtime dereferences /pnpm/store. Never cache-mount node_modules
# itself — that directory must persist into the image, and mounting it is the
# classic "vite: not found" crash-loop.
#
# Measured on this repo (608 packages): cold store 33.8s, warm store 7.2s
# ("reused 608, downloaded 0"). NOTE when benchmarking: `docker build --no-cache`
# starts the cache mount EMPTY, so it always reports "reused 0, downloaded 608"
# and makes a working mount look broken. Force a re-run with a changed build arg
# instead if you want to time a warm install.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile

COPY . .

# The app imports '@braisenly/ui/new-tab-dropdown' and '/code-block', whose package exports point at
# design-system/ui/dist — a gitignored build artifact. Without this the image
# only builds when the developer's working tree happens to contain a dist from
# an earlier local build; a clean checkout fails module resolution in `pnpm
# build` and in the vite dev server alike. apps/tabbar-harness already encodes
# this same dependency as a prebuild/predev hook.
RUN pnpm --filter @braisenly/ui build

FROM base AS build

RUN pnpm build

FROM base AS dev

EXPOSE 5250

# Vite directly, NEVER `pnpm dev`. The `dev` script front-runs
# scripts/adagio-dev.mjs, a host-only supervisor that refuses to start unless
# hostname === adagio; in a container the hostname is the container id, so it
# exits 1 before vite is ever reached and `restart: unless-stopped` turns that
# into an infinite crash loop. compose.dev.yml also overrides `command:` for
# the same reason — this keeps the image correct on its own, so running it
# outside that override (docker run, a plain `docker compose up`, Docker
# Desktop's run button) no longer crash-loops.
CMD ["sh", "-c", "pnpm exec vite --host 0.0.0.0 --port ${MDE_DEV_PORT:-5250}"]

FROM nginxinc/nginx-unprivileged:1.29-alpine AS runtime

USER root

RUN apk add --no-cache curl

COPY --from=build --chown=101:101 /app/dist /usr/share/nginx/html
COPY --chown=101:101 nginx.conf /etc/nginx/nginx.conf.template
COPY --chmod=755 --chown=101:101 docker/nginx-entrypoint.sh /docker-entrypoint.sh

USER 101

EXPOSE 8080

ENTRYPOINT ["/docker-entrypoint.sh"]
