#!/bin/sh
# Configures the web app from the container's environment, then starts Caddy:
# writes /.well-known/busypeople.json (the app's configuration, read by the
# app and by other clients such as the command line app) and the
# Content-Security-Policy the Caddyfile serves.
#
#   BUSYPEOPLE_API_URL         required, the API's origin: https://api.example.com
#   BUSYPEOPLE_APP_DOMAIN      required, the app's domain, whose subdomains are
#                              the workspaces: example.com
#   BUSYPEOPLE_EXTRA_ORIGINS   optional, space-separated origins the app may
#                              also load images, media and data from (file
#                              storage on another domain…)
#   BUSYPEOPLE_SFU_URL         optional, space-separated origins of the calls'
#                              media servers (SFUs), when not on the API:
#                              wss://sfu.example.com, or with a wildcard
#                              wss://*.calls.example.com
#   BUSYPEOPLE_CSP_REPORT_ONLY optional, "true" to report policy violations
#                              in the browser console instead of blocking
set -eu

fail() {
	echo "entrypoint: $*" >&2
	exit 1
}

API_URL="${BUSYPEOPLE_API_URL:-}"
APP_DOMAIN="${BUSYPEOPLE_APP_DOMAIN:-}"
EXTRA="${BUSYPEOPLE_EXTRA_ORIGINS:-}"
SFU_URL="${BUSYPEOPLE_SFU_URL:-}"

# The lists are split on spaces: their wildcards aren't file names.
set -f

# Strict checks: the values end up in a script and in headers.
printf '%s' "$API_URL" | grep -Eq '^https?://[A-Za-z0-9.-]+(:[0-9]+)?$' ||
	fail "BUSYPEOPLE_API_URL must be an origin, like https://api.example.com (no path, no trailing slash); got '$API_URL'"
printf '%s' "$APP_DOMAIN" | grep -Eq '^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$' ||
	fail "BUSYPEOPLE_APP_DOMAIN must be a domain, like example.com; got '$APP_DOMAIN'"
for origin in $EXTRA; do
	printf '%s' "$origin" | grep -Eq '^https?://(\*\.)?[A-Za-z0-9.-]+(:[0-9]+)?$' ||
		fail "BUSYPEOPLE_EXTRA_ORIGINS: '$origin' isn't an origin"
done
for origin in $SFU_URL; do
	printf '%s' "$origin" | grep -Eq '^wss?://(\*\.)?[A-Za-z0-9.-]+(:[0-9]+)?$' ||
		fail "BUSYPEOPLE_SFU_URL: '$origin' isn't an origin, like wss://sfu.example.com or wss://*.calls.example.com (no path, no trailing slash)"
done

# The realtime socket is on the API, over ws(s); the calls' signaling on
# the SFUs, which may be elsewhere.
case "$API_URL" in
https://*) API_WS="wss://${API_URL#https://}" ;;
*) API_WS="ws://${API_URL#http://}" ;;
esac
APP="https://$APP_DOMAIN"

RUNTIME_DIR="${BUSYPEOPLE_RUNTIME_DIR:-/tmp/busypeople}"
mkdir -p "$RUNTIME_DIR"
# The app's configuration, the same on every host of the app: where the
# API is, the app's domain, and the version of this app. The version is the
# build's (/version.json), checked by the build already.
APP_VERSION=$(sed -n 's/.*"version":"\([A-Za-z0-9._-]*\)".*/\1/p' /srv/version.json 2>/dev/null || true)
mkdir -p "$RUNTIME_DIR/.well-known"
cat >"$RUNTIME_DIR/.well-known/busypeople.json" <<DISCOVERY
{"api_url":"$API_URL","app_domain":"$APP_DOMAIN","version":"${APP_VERSION:-dev}"}
DISCOVERY

# Scripts only from the app itself, and WebAssembly (the call effects).
# Styles allow inline ones: the UI libraries inject <style> elements.
CSP="default-src 'self'"
CSP="$CSP; script-src 'self' 'wasm-unsafe-eval'"
CSP="$CSP; style-src 'self' 'unsafe-inline'"
CSP="$CSP; font-src 'self' data:"
CSP="$CSP; img-src 'self' data: blob: $API_URL $EXTRA"
CSP="$CSP; media-src 'self' data: blob: $API_URL $EXTRA"
CSP="$CSP; connect-src 'self' data: blob: $API_URL $API_WS $SFU_URL $EXTRA"
CSP="$CSP; worker-src 'self' blob:"
CSP="$CSP; frame-src 'self' $APP"
CSP="$CSP; object-src 'none'; base-uri 'self'; form-action 'self'"
# The vault page: framed by the workspaces only. The wildcard also covers
# admin.$APP_DOMAIN, which the vault refuses itself (a CSP can't leave one
# subdomain out). The bare app domain serves no app any more.
VAULT_CSP="default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"
VAULT_CSP="$VAULT_CSP; frame-ancestors https://*.$APP_DOMAIN"
CSP="$CSP; frame-ancestors 'none'"

if [ "${BUSYPEOPLE_CSP_REPORT_ONLY:-false}" = "true" ]; then
	BUSYPEOPLE_CSP_HEADER=Content-Security-Policy-Report-Only
else
	BUSYPEOPLE_CSP_HEADER=Content-Security-Policy
fi

# Collapses the spaces left by an empty list, and the line breaks of one
# written on several lines.
BUSYPEOPLE_CSP=$(printf '%s' "$CSP" | tr -s '[:space:]' ' ' | sed 's/ ;/;/g')
BUSYPEOPLE_VAULT_CSP="$VAULT_CSP"
export BUSYPEOPLE_CSP BUSYPEOPLE_CSP_HEADER BUSYPEOPLE_VAULT_CSP
export BUSYPEOPLE_RUNTIME_DIR="$RUNTIME_DIR"

echo "entrypoint: API $API_URL, app domain $APP_DOMAIN ($BUSYPEOPLE_CSP_HEADER)"
exec "$@"
