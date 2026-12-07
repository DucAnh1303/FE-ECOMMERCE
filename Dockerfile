# Image chạy FE ShopDA: nginx phục vụ dist/ + reverse proxy /api, /ws tới Gateway.
# dist/ được build sẵn bởi Jenkins (npm ci && npm run build) trước khi docker build.
FROM nginx:1.27-alpine

# Gateway trên máy host (Docker Desktop). Ghi đè khi chạy: -e GATEWAY_UPSTREAM=host:port
ENV GATEWAY_UPSTREAM=host.docker.internal:8080

COPY deploy/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY dist/ /usr/share/nginx/html/

EXPOSE 80
