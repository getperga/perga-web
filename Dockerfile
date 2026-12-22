# Build stage
FROM node:24.22.3-alpine AS builder

WORKDIR /app

# Copy package files
COPY package.json .
COPY package-lock.json .
RUN npm ci

# Copy configs
COPY tsconfig.json .
COPY tsconfig.app.json .
COPY tsconfig.node.json .
COPY tailwind.config.js .
COPY eslint.config.js .
COPY vite.config.ts .

# Copy app code and assets
COPY index.html .
COPY public ./public
COPY src ./src

# Copy config template and generator script
COPY config.json.template ./
COPY scripts ./scripts
RUN mkdir -p public

# Build the application (build script generates public/config.json then builds)
RUN npm run build

## Runner stage
FROM nginx:1.31.11-alpine3.24-slim@sha256:16e1ee2677b0d3bd86f318c5d92e53e77fd84ee60a51313f712b805367059865 AS runner

ARG OPENSSL_SECURITY_VERSION=3.5.10-r0
ARG BUSYBOX_SECURITY_VERSION=1.37.0-r35
ARG ZLIB_SECURITY_VERSION=1.4-r0

# install vendor security fixes on the pinned runtime base
RUN apk add --no-cache --upgrade \
    busybox="$BUSYBOX_SECURITY_VERSION" \
    busybox-binsh="$BUSYBOX_SECURITY_VERSION" \
    ssl_client="$BUSYBOX_SECURITY_VERSION" \
    libcrypto3="$OPENSSL_SECURITY_VERSION" \
    libssl3="$OPENSSL_SECURITY_VERSION" \
    zlib="$ZLIB_SECURITY_VERSION"

# Copy built assets
COPY --from=builder /app/dist /usr/share/nginx/html

# Nginx config
COPY nginx/nginx.conf /etc/nginx/nginx.conf

# Copy runtime config template and entrypoint
COPY config.json.template /etc/perga/config.json.template
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

EXPOSE 80

ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
