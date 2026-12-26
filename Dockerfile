FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/* && npm install -g pnpm@12.18.0
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/campusflow/package.json ./apps/campusflow/
COPY services/campus-api/package.json ./services/campus-api/
COPY services/deploy-worker/package.json ./services/deploy-worker/
RUN --mount=type=cache,target=/pnpm/store pnpm install --store-dir=/pnpm/store --frozen-lockfile

FROM deps AS campus-migrate
COPY campus.config.ts ./
COPY packages/campus-database ./packages/campus-database
COPY scripts/campus-db.mjs ./scripts/
USER node
CMD ["node","scripts/campus-db.mjs","--migrate-campus"]

FROM campus-migrate AS campus-build
USER root
COPY services/campus-api ./services/campus-api
COPY apps/campusflow ./apps/campusflow
RUN pnpm run campus:build && pnpm --filter @pulseops/campus-api deploy --legacy --prod /runtime

FROM base AS campus
ENV NODE_ENV=production CAMPUS_PUBLIC=/app/public CAMPUS_BIND=0.0.0.0
COPY --from=campus-build /runtime/node_modules ./node_modules
COPY --from=campus-build /app/services/campus-api/package.json ./
COPY --from=campus-build /app/services/campus-api/dist ./dist
COPY --from=campus-build /app/apps/campusflow/out ./public
USER node
EXPOSE 3200
CMD ["node","dist/main.js"]

FROM deps AS control-migrate
COPY prisma.config.ts ./
COPY scripts/worker-role.mjs ./scripts/
COPY packages/database ./packages/database
USER node
CMD ["node","scripts/worker-role.mjs"]

FROM control-migrate AS api-build
USER root
COPY apps/api ./apps/api
RUN pnpm exec prisma generate && pnpm --filter @pulseops/api build && pnpm --filter @pulseops/api deploy --legacy --prod /runtime

FROM base AS control-api
ENV NODE_ENV=production
COPY --from=api-build /runtime/node_modules ./node_modules
COPY --from=api-build /app/apps/api/package.json ./
COPY --from=api-build /app/apps/api/dist ./dist
USER node
EXPOSE 4000
CMD ["node","dist/main.js"]

FROM deps AS web-build
ENV STANDARD_BUILD=1
COPY apps/web ./apps/web
RUN pnpm --filter @pulseops/web build

FROM base AS control-web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=web-build /app/apps/web/.next/standalone ./
COPY --from=web-build /app/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
CMD ["node","apps/web/server.js"]

FROM deps AS worker-build
COPY services/deploy-worker ./services/deploy-worker
RUN pnpm --filter @pulseops/deploy-worker deploy --legacy --prod /runtime

FROM base AS worker
ENV NODE_ENV=production
COPY --from=worker-build /runtime ./
USER node
CMD ["node","worker.mjs"]
