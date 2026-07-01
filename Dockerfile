# Stage 1: Build
FROM node:18 AS builder
WORKDIR /app

# Install deps from lockfile
COPY package.json package-lock.json ./
RUN npm ci

# App sources
COPY . .

# --- Build-time metadata (provided by Jenkins) ---
ARG BUILD_VER=dev
ARG COMMIT_SHA=nogit
ARG BUILT_AT

# Expose to Vite at build time (same as yours)
ENV VITE_APP_VERSION=${BUILD_VER} \
    VITE_APP_COMMIT=${COMMIT_SHA} \
    VITE_APP_BUILT_AT=${BUILT_AT}

# Write a runtime-readable version file BEFORE build (same as yours)
RUN set -eu; \
    mkdir -p public; \
    echo "Writing app-version.json (BUILD_VER=${BUILD_VER}, COMMIT_SHA=${COMMIT_SHA}, BUILT_AT=${BUILT_AT})"; \
    printf '{"version":"%s","commit":"%s","builtAt":"%s"}\n' \
    "${BUILD_VER}" "${COMMIT_SHA%%????????????????????????????????????????????????????????????}" "${BUILT_AT:-unknown}" \
    > public/app-version.json

# Optional: silence Browserslist warning
ENV BROWSERSLIST_IGNORE_OLD_WARNING=1

# Build
RUN npm run build

# Stage 2: Serve with NGINX
FROM nginx:stable-alpine

# App
COPY --from=builder /app/dist/ /usr/share/nginx/html/
# Also expose the version JSON at a stable path for debugging
COPY --from=builder /app/public/app-version.json /usr/share/nginx/html/app-version.json

# 🔑 Add SPA history-mode fallback so /foo/bar serves index.html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
