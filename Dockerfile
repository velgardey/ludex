FROM node:24-bookworm-slim AS web
WORKDIR /src
RUN --mount=type=secret,id=build_ca,target=/etc/ssl/certs/ca-certificates.crt NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt npm install --global pnpm@11.24.0
COPY . .
RUN --mount=type=secret,id=build_ca,target=/etc/ssl/certs/ca-certificates.crt NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt pnpm --filter 'ludex...' install --frozen-lockfile
ENV NEXT_PUBLIC_API_URL=/api NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM golang:1.27.1-alpine AS api
WORKDIR /src
COPY apps/backend/go.mod apps/backend/go.sum ./
RUN --mount=type=secret,id=build_ca,target=/etc/ssl/certs/ca-certificates.crt go mod download
COPY apps/backend/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /ludex ./cmd/ludex

FROM alpine:3.23
RUN test -s /etc/ssl/certs/ca-certificates.crt
COPY --from=api /ludex /ludex
COPY --from=web /src/out /site
COPY --chmod=755 scripts/start-render.sh /start-render
ENV LUDEX_ENV=production LUDEX_HOST=0.0.0.0 LUDEX_WEB_DIR=/site
USER 65532:65532
EXPOSE 10000
CMD ["/ludex", "serve"]
