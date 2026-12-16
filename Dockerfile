FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN node build && node --test woodson/validation.test.mts woodson/replays.test.mts
RUN npm prune --omit=dev --ignore-scripts --no-audit --no-fund
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app /app
COPY woodson/server.cjs /app/config/config.js
RUN mkdir -p logs databases && chown -R node:node logs databases config
USER node
CMD ["node","pokemon-showdown","start","--skip-build"]
