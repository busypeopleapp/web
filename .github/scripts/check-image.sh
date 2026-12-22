#!/bin/sh
# Checks the web image from the inside (docker run … sh check-image.sh):
# starts Caddy as the image would, then checks the app, its headers, its
# runtime configuration and its version. VERSION: the expected version.
(entrypoint.sh caddy run --config /etc/caddy/Caddyfile --adapter caddyfile >/tmp/caddy.log 2>&1 &)
for i in 1 2 3 4 5 6 7 8 9 10; do wget -q -O /dev/null http://127.0.0.1:8080/healthz && break; sleep 1; done
set -e
trap 'cat /tmp/caddy.log' EXIT
get() { wget -q -S -O /tmp/body "http://127.0.0.1:8080$1" 2>/tmp/headers; }
get / && grep -q '<div id="root">' /tmp/body
grep -q "<meta content=\"${VERSION}\" name=\"busypeople-version\">" /tmp/body
get /some/deep/link && grep -q '<div id="root">' /tmp/body
grep -q "Content-Security-Policy: default-src 'self'" /tmp/headers
grep -q "frame-ancestors 'none'" /tmp/headers
get /.well-known/busypeople.json && grep -q "{\"api_url\":\"https://api.example.com\",\"app_domain\":\"example.com\",\"version\":\"${VERSION}\"}" /tmp/body
grep -q "Cache-Control: no-cache" /tmp/headers
grep -qi "Content-Type: application/json" /tmp/headers
grep -q "Access-Control-Allow-Origin: \*" /tmp/headers
get /version.json && grep -q "\"version\":\"${VERSION}\"" /tmp/body
grep -q "Cache-Control: no-cache" /tmp/headers
get /e2ee-vault.html && grep -q 'frame-ancestors https://\*.example.com' /tmp/headers
! wget -q -O /dev/null http://127.0.0.1:8080/assets/missing.js
echo "image OK"
