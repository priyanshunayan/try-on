FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN ONNXRUNTIME_NODE_INSTALL=skip npm ci

# Use the worker's own loader to cache the processor, config and fp32 weights.
COPY server/tryon/segment.ts ./server/tryon/
RUN node --input-type=module -e "import { segment } from './server/tryon/segment.ts'; await segment('/app/models', Buffer.alloc(224 * 224 * 3), 224, 224)"

COPY tsconfig.json vite.config.ts ./
COPY scripts/build.ts ./scripts/
COPY shared ./shared
COPY web ./web
ARG VITE_CONTACT_EMAIL
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data
RUN mkdir /data && chown node:node /data
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/models ./models
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY shared ./shared
COPY server ./server
COPY scripts/backup.ts ./scripts/
USER node:node
EXPOSE 8080
# The volume hides anything placed under /data at build time.
CMD ["sh", "-ec", "ln -sfnT /app/models \"$DATA_DIR/models\"; exec node server/index.ts"]
