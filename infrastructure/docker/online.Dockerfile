FROM node:24.16.0-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*

FROM base AS build
WORKDIR /workspace
RUN npm install --global pnpm@12.28.0
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm exec turbo run build --filter=@patriki/server --filter=@patriki/web
RUN pnpm --filter @patriki/server --prod deploy --legacy /stage     && find apps/web/dist -type f -name '*.map' -delete

FROM build AS migrate
WORKDIR /workspace/apps/server
USER node
ENTRYPOINT ["node", "/workspace/infrastructure/docker/online-entry.mjs", "migrate"]

FROM base AS api
# Local sendmail-compatible handoff; requires operator-owned relay configuration when enabled.
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends msmtp && rm -rf /var/lib/apt/lists/*
WORKDIR /srv
COPY --from=build /stage/node_modules ./node_modules
COPY --from=build /workspace/apps/server/dist ./dist
COPY --from=build /workspace/apps/server/package.json ./package.json
COPY --from=build /workspace/LICENSE /workspace/NOTICE /workspace/THIRD_PARTY_NOTICES.txt ./
COPY infrastructure/docker/online-entry.mjs ./online-entry.mjs
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3317
ENTRYPOINT ["node", "online-entry.mjs", "server"]

FROM nginxinc/nginx-unprivileged:1.28-alpine AS site
COPY --from=build /workspace/apps/web/dist /usr/share/nginx/html
COPY infrastructure/docker/site.conf /etc/nginx/conf.d/default.conf
