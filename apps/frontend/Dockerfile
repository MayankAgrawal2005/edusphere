FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/frontend/package.json ./apps/frontend/
RUN npm ci --workspace=packages/shared --workspace=apps/frontend --include-workspace-root
COPY packages/shared ./packages/shared
COPY apps/frontend ./apps/frontend
RUN npm run build:shared && npm run build:frontend

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S edusphere && adduser -S edusphere -G edusphere
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/frontend/.next ./apps/frontend/.next
COPY --from=builder /app/apps/frontend/public ./apps/frontend/public
COPY --from=builder /app/apps/frontend/package.json ./apps/frontend/
COPY --from=builder /app/apps/frontend/next.config.ts ./apps/frontend/
USER edusphere
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://localhost:3000 || exit 1
CMD ["npm", "run", "start", "--workspace=apps/frontend"]
