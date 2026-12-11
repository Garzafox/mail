# syntax=docker/dockerfile:1

FROM node:26-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS build
WORKDIR /app

RUN npm install -g pnpm@10.30.1 && pnpm --version

COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

COPY . .

ARG SOURCE_COMMIT
ARG VITE_CONVEX_URL
ARG VITE_CONVEX_SITE_URL
RUN test -n "${SOURCE_COMMIT:-}" || { echo "SOURCE_COMMIT build arg is required"; exit 1; }
RUN VITE_GIT_SHA="${SOURCE_COMMIT}" VITE_CONVEX_URL="${VITE_CONVEX_URL:-}" VITE_CONVEX_SITE_URL="${VITE_CONVEX_SITE_URL:-}" pnpm run build

FROM node:26-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV NODE_OPTIONS=--max-old-space-size=384

ARG APP_ENV=production
ARG SOURCE_COMMIT
ENV APP_ENV=${APP_ENV}
ENV SOURCE_COMMIT=${SOURCE_COMMIT}

RUN addgroup -S app && adduser -S app -G app

COPY --from=build --chown=app:app /app/.output ./.output

USER app
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -T 4 -O- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1

CMD ["node", ".output/server/index.mjs"]
