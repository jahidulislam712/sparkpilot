# syntax=docker/dockerfile:1

FROM node:24.15-alpine AS dependencies
WORKDIR /app
RUN npm install --global pnpm@12.6.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @sparkpilot/api...

FROM dependencies AS build
WORKDIR /app
COPY packages/config packages/config
COPY packages/db packages/db
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @sparkpilot/config build \
  && pnpm --filter @sparkpilot/shared build \
  && pnpm --filter @sparkpilot/db build \
  && pnpm --filter @sparkpilot/api build \
  && pnpm --filter @sparkpilot/api deploy --prod --no-optional /app/deploy

FROM node:24.15-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV API_HOST=0.0.0.0
ENV API_PORT=3000
RUN apk upgrade --no-cache \
  && apk add --no-cache 'busybox>=1.37.0-r34' 'busybox-binsh>=1.37.0-r34' 'ssl_client>=1.37.0-r34' \
  && addgroup -S sparkpilot \
  && adduser -S sparkpilot -G sparkpilot \
  && rm -rf /usr/local/lib/node_modules/npm \
  && rm -rf /usr/local/lib/node_modules/corepack \
  && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=build --chown=sparkpilot:sparkpilot /app/apps/api/dist ./dist
COPY --from=build --chown=sparkpilot:sparkpilot /app/deploy/node_modules ./node_modules
USER sparkpilot
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health/live').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "dist/src/main.js"]
