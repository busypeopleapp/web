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
# The policy written for a value of BUSYPEOPLE_SFU_URL.
csp() { BUSYPEOPLE_SFU_URL="$1" BUSYPEOPLE_RUNTIME_DIR=/tmp/csp entrypoint.sh printenv BUSYPEOPLE_CSP 2>&1; }
csp '' | grep -q 'connect-src [^;]* wss://api.example.com;'
csp 'wss://sfu.example.com' | grep -q 'connect-src [^;]* wss://api.example.com wss://sfu.example.com;'
csp 'wss://sfu.example.com:8443 wss://*.calls.example.com' | grep -q 'connect-src [^;]* wss://sfu.example.com:8443 wss://\*.calls.example.com;'
# Refused, naming the wrong one.
for bad in 'wss://*' 'https://sfu.example.com' 'wss://sfu.example.com/path' 'wss://sfu.*.example.com'; do
  csp "wss://sfu.example.com $bad" | grep -qF "BUSYPEOPLE_SFU_URL: '$bad' isn't an origin"
done
echo "image OK"
