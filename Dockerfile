FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 BUILD_STANDALONE=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine
WORKDIR /app
# Docker sets HOSTNAME to the container ID, and the server would bind to that alone.
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
# Owned by node so the server can write its cache to .next.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# Where compose.yaml mounts the volume for synced histories. New volumes copy this folder's owner.
RUN mkdir /data && chown node:node /data
ENV DATABASE_DIR=/data
USER node
EXPOSE 3000
CMD ["node", "server.js"]
