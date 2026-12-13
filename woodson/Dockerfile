FROM node:24-bookworm-slim
WORKDIR /editor
COPY woodson/package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY woodson/ ./
ARG TUNNEL_UID
RUN mkdir -p history && chown "$TUNNEL_UID" history
USER ${TUNNEL_UID}:65534
CMD ["node","--disable-proto=throw","--disallow-code-generation-from-strings","admin.mts"]
