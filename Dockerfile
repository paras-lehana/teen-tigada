# Trishund AI - Event Manager: one container serving the JSON API under /api and the built web app on the same origin.
#
# Stage 1 installs every dependency and builds the web app (Vite -> dist/web) and the server
# (tsc -> dist/node). Stage 2 installs the production dependencies only and copies dist, so the
# runtime image carries no compiler, sources, tests or dev tooling.
#
# Efficiency: "dependencies" in package.json are only what the server loads at runtime (express,
# helmet, compression, zod). React, the router and every other browser library are bundled into
# dist/web by Vite at build time, so they are devDependencies and never enter the runtime image.

# Both stages start from one base image pinned by digest (node:24-alpine as published 2026-11-11), so
# a rebuild never picks up a different image under the same tag.
ARG NODE_IMAGE=node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5

FROM ${NODE_IMAGE} AS build
WORKDIR /app

# Manifests first: the dependency layer stays cached until package.json or the lockfile changes.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Build configs and sources only; .dockerignore keeps tests, docs, e2e, .env and local builds out.
COPY tsconfig.base.json tsconfig.server.json tsconfig.web.json vite.config.ts ./
COPY src ./src
RUN npm run build

FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
# Pick up Alpine security patches released after the pinned base image was published.
RUN apk upgrade --no-cache
ENV NODE_ENV=production \
    PORT=8080

# package.json also gives the server its name and version for /api/health. No install scripts run:
# none of the runtime packages needs one.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
  && npm cache clean --force

COPY --from=build /app/dist ./dist
# Saved plans: a volume mounted here starts out writable by the app's own user (PLAN_STORE_PATH).
RUN mkdir -p /data && chown node:node /data

USER node
EXPOSE 8080
# Docker marks the container unhealthy if /api/health stops answering. Node 24 has fetch built in.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Node marks its built-in SQLite (the saved plans) as experimental; the notice would only clutter the log.
CMD ["node", "--disable-warning=ExperimentalWarning", "dist/node/server/index.js"]
