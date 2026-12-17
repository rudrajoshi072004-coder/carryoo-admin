# Carryoo Admin — production static build served by nginx (Railway-ready)

FROM node:20-alpine AS build

WORKDIR /app

# Railway sets NODE_ENV=production during build; devDependencies are required for Vite/tsc.
ENV NODE_ENV=development
ENV NPM_CONFIG_PRODUCTION=false

COPY package.json package-lock.json ./
# Use npm install (not npm ci) so minor lock drift on Linux does not fail the deploy.
RUN npm install --include=dev --no-audit --no-fund

COPY . .

# Vite bakes this into the bundle at build time — set in Railway Variables.
ARG VITE_API_BASE_URL=https://nashik-flow-backend-production.up.railway.app/api/v1
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ARG VITE_SENTRY_DSN=
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
ARG VITE_SENTRY_ENVIRONMENT=production
ENV VITE_SENTRY_ENVIRONMENT=$VITE_SENTRY_ENVIRONMENT
ARG VITE_SENTRY_RELEASE=
ENV VITE_SENTRY_RELEASE=$VITE_SENTRY_RELEASE

RUN npm run build

FROM nginx:1.27-alpine AS runtime

RUN apk add --no-cache gettext wget

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh \
    && sed -i 's/\r$//' /docker-entrypoint.sh \
    && rm -f /etc/nginx/conf.d/default.conf

ENV PORT=8080
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${PORT:-8080}/health" || exit 1'

ENTRYPOINT ["/docker-entrypoint.sh"]
