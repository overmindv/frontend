FROM node:24-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_URL=/graphql
ARG VITE_MEDIA_DOWNLOAD_ORIGINS=
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_MEDIA_DOWNLOAD_ORIGINS=${VITE_MEDIA_DOWNLOAD_ORIGINS}
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine3.24@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03 AS nginx-base

FROM nginx-base AS runtime
USER root
RUN apk del --no-cache nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt && \
    apk upgrade --no-cache && \
    apk add --no-cache 'nginx>=1.30.7-r0' 'libcrypto3>=3.5.9-r2' 'libssl3>=3.5.9-r2'
# Сохраняем временные пути и include из непривилегированного образа при обновлении пакета.
COPY --from=nginx-base /etc/nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
USER 101:101
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1
