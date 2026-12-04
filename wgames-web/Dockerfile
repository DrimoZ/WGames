# Built from the repository root: docker build -f wgames-web/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY wgames-shared/package.json wgames-shared/
COPY wgames-api/package.json wgames-api/
COPY wgames-web/package.json wgames-web/
RUN npm ci --workspace wgames-web --ignore-scripts
COPY wgames-shared wgames-shared
COPY wgames-web wgames-web
RUN npm run build:web
# Link previews need a full address for the home page image.
ARG PUBLIC_URL=
RUN if [ -n "$PUBLIC_URL" ]; then sed -i "s#content=\"og-image.png\"#content=\"$PUBLIC_URL/og-image.png\"#" wgames-web/dist/web/browser/index.html; fi

# Caddy serves the site, passes /api/ to the API and gets the HTTPS certificate for SITE_ADDRESS.
FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/wgames-web/dist/web/browser /srv
