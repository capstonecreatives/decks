# Node 22 (latest patch: needs 22.13+ for the built-in SQLite) + Chromium for
# PF pages that redirect with JavaScript.
FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev \
 && npm install --no-save playwright@1.49.1 \
 && npx playwright install --with-deps chromium \
 && rm -rf /var/lib/apt/lists/* /root/.npm
COPY . .
ENV NODE_ENV=production DATA_DIR=/data PORT=3000
EXPOSE 3000
# Mount a persistent volume at /data (database + WhatsApp sessions).
CMD ["node", "--disable-warning=ExperimentalWarning", "src/server.js"]
