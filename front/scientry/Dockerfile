# Scientry Next.js frontend — replaces the Vue `client/` image.
# Requires Node 20.9+ (Next.js 16). Build with:
#   docker build --build-arg BASE_PATH=/lims --build-arg API_PROXY_TARGET=http://lims_server:5000 -t scientry-front .
#
# Traefik / nginx in front should forward the same path prefix as BASE_PATH
# (historically `/lims` — see client/subpath.template).

FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG BASE_PATH=
ARG API_PROXY_TARGET=http://lims_server:5000
ENV BASE_PATH=$BASE_PATH
ENV API_PROXY_TARGET=$API_PROXY_TARGET
ENV NEXT_OUTPUT=standalone
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

ARG BASE_PATH=
ENV BASE_PATH=$BASE_PATH

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
