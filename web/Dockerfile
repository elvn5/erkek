# syntax=docker/dockerfile:1
# Builds one Angular app of the workspace: --build-arg APP=web | admin
#   web:   server-side rendered (Node), so stories and profiles reach search engines as HTML.
#   admin: static SPA behind Caddy.
ARG APP=web

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
ARG APP
RUN npx ng build ${APP} --configuration production

FROM node:22-alpine AS runtime-web
WORKDIR /app
ENV NODE_ENV=production PORT=4000
# The server bundle includes its dependencies: only the build output is needed.
COPY --from=build /app/dist/web ./dist/web
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO /dev/null http://127.0.0.1:4000/robots.txt || exit 1
CMD ["node", "dist/web/server/server.mjs"]

FROM caddy:2-alpine AS runtime-admin
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist/admin/browser /srv
EXPOSE 80

FROM runtime-${APP}
