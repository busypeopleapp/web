# The web app, served by Caddy. Built from the static site `pnpm build`
# writes to apps/web/dist (the CI's build job), with apps/web as context:
#
#   docker build -f apps/web/docker/Dockerfile -t busypeople-web apps/web
#
# Configured when the container starts (see entrypoint.sh), so one image
# runs anywhere. Listens on :8080, plain HTTP, as a non-root user.

ARG CADDY_VERSION=2.10

# The official binary has a file capability (to bind ports below 1024),
# which a container run with no-new-privileges refuses to execute: drop it,
# as the app listens on 8080.
FROM caddy:${CADDY_VERSION}-alpine AS caddy
RUN apk add --no-cache libcap-utils && setcap -r /usr/bin/caddy

FROM alpine:3.22

ARG VERSION=dev
ARG REVISION=unknown
LABEL org.opencontainers.image.title="BusyPeople web" \
      org.opencontainers.image.description="The BusyPeople web app, served by Caddy" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}"

RUN apk add --no-cache ca-certificates mailcap \
    && adduser -D -H -u 10001 -s /sbin/nologin busypeople

COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/entrypoint.sh
# Owned by root: the server can read the site, not change it. The build's
# .well-known/busypeople.json is left out, written at start instead.
COPY --chmod=a+rX dist/ /srv/
RUN rm -f /srv/.well-known/busypeople.json

USER busypeople
# Caddy's own files and busypeople.json: under /tmp, a tmpfs when the container
# runs read-only.
ENV XDG_CONFIG_HOME=/tmp/caddy/config \
    XDG_DATA_HOME=/tmp/caddy/data \
    BUSYPEOPLE_RUNTIME_DIR=/tmp/busypeople
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
