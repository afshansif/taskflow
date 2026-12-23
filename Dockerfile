# Stage 1: install production dependencies only
FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Stage 2: the image that is shipped
FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DATA_FILE=/app/data/taskflow.json

COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY public ./public
RUN mkdir data && chown node:node data

# Set last so a new commit does not invalidate the cached layers above
ARG GIT_COMMIT=local
ARG BUILT_BY=local
ENV GIT_COMMIT=$GIT_COMMIT BUILT_BY=$BUILT_BY

USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO /dev/null "http://127.0.0.1:$PORT/health" || exit 1
CMD ["node", "src/server.js"]
