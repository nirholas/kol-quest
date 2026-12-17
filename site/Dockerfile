# Production image for the kol.quest web app. Build from site/:
#   docker build -t kol-quest .
# NEXT_PUBLIC_* values are compiled into the browser bundle, so they are build
# arguments. Secrets (DATABASE_URL, BETTER_AUTH_SECRET, ...) are runtime only.
FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
ARG NEXT_PUBLIC_URL=https://kol.quest
ENV NEXT_PUBLIC_URL=$NEXT_PUBLIC_URL \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_URL \
    NEXT_PUBLIC_BASE_URL=$NEXT_PUBLIC_URL \
    NEXT_PUBLIC_BETTER_AUTH_URL=$NEXT_PUBLIC_URL \
    NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
COPY --from=build --chown=node:node /app/package.json /app/next.config.js ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/data ./data
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0"]
