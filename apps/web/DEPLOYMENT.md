# Deploying the web app

The web app ships as a Docker image: the static site served by Caddy, over plain HTTP on port 8080, as a non-root user, for any domain: it holds no host or domain of its own. A front proxy on the host handles TLS, HSTS and the domains, and routes the API to the server.

To run all of BusyPeople on one host, follow the server's [Docker Compose example](https://github.com/busypeopleapp/server/blob/main/deployments/compose/README.md) instead: it has this image, the server and one Caddy in front of both. This page is for running the web app's image elsewhere, or behind your own proxy. Only one proxy can hold ports 80 and 443 of a host: don't add the one below to a host that runs that example.

```
browser ──https──▶ front Caddy (host) ──▶ web image :8080   example.com, *.example.com
                                      └──▶ API server        api.example.com
```

| Address                  | What it serves                                                                                       |
|--------------------------|------------------------------------------------------------------------------------------------------|
| `admin.example.com`      | The instance's own pages: its admins' pages, and everyone's account page (their workspaces, exports) |
| `<slug>.example.com`     | A workspace                                                                                          |
| `example.com`            | Only the key vault (`/e2ee-vault.html` and its assets). Any other page sends the visitor to the server's `common.root_redirect` public setting (default `https://busypeople.app`), or to `admin.example.com` when that setting can't be read or names `example.com` itself |

`admin`, `www` and `api` are reserved by the server: no workspace can have these slugs.

## The image

Published by the `Publish` workflow of each release tag (`vX.Y.Z`), public on GitHub's container registry, for amd64 and arm64 (Docker pulls the host's):

| Tag                                  | What                                      |
|--------------------------------------|-------------------------------------------|
| `ghcr.io/busypeopleapp/web:vX.Y.Z`   | A release, once its image check passed    |
| `ghcr.io/busypeopleapp/web:latest`   | The last release                          |
| `ghcr.io/busypeopleapp/web:<commit>` | A release, by its commit                  |

It's configured when the container starts:

| Variable                     | Required | Example                   | What                                                                                     |
|------------------------------|----------|---------------------------|------------------------------------------------------------------------------------------|
| `BUSYPEOPLE_API_URL`         | yes      | `https://api.example.com` | The API's origin (no path, no trailing slash). The realtime socket uses it too (`wss://`) |
| `BUSYPEOPLE_APP_DOMAIN`      | yes      | `example.com`             | The app's domain. Workspaces are its subdomains (`acme.example.com`)                     |
| `BUSYPEOPLE_EXTRA_ORIGINS`   | no       | `https://files.example.com` | Space-separated origins the app may also load images, media and data from (file storage on another domain) |
| `BUSYPEOPLE_SFU_URL`         | no       | `wss://sfu.example.com`   | Space-separated origins of the calls' media servers (SFUs), when they aren't on the API. Calls can't connect to one that isn't listed (blocked by the Content-Security-Policy). `wss://*.calls.example.com` allows every subdomain, but not `calls.example.com` itself |
| `BUSYPEOPLE_CSP_REPORT_ONLY` | no       | `true`                    | Reports Content-Security-Policy violations in the browser console instead of blocking   |

A missing or malformed value stops the container with a message saying which.

### What it serves

- `/.well-known/busypeople.json`: the configuration above, written at start, with this image's version: `{"api_url":"https://api.example.com","app_domain":"example.com","version":"v1.2.3"}`. The app reads it when it starts, and other clients, such as the command line app, read it to find the API from any address of the app (the app domain, `admin.example.com` or a workspace). Never cached, readable from any origin. Clients rely on `api_url` and `app_domain` only: `version` may be missing. A proxy in front of several instances may answer this path itself, for each host it serves.
- `/assets/*`: cached for a year (hashed names).
- `/e2ee-vault.html`: the key vault the workspaces embed from the bare app domain; only the app domain's subdomains may frame it, and it answers the workspaces only (never `admin.example.com`).
- `/healthz`: `ok`, for the health check.
- `/version.json`: the version deployed (`{"version":"v1.2.3"}`), never cached. Open pages read it to offer a reload after a new release: a proxy in front must not cache it either.
- Anything else: `index.html` (the app's routes), never cached, so a release is picked up at the next load.

Every page gets a strict Content-Security-Policy (scripts from the app only), `nosniff`, a referrer policy, `Cross-Origin-Opener-Policy` and a `Permissions-Policy` allowing camera, microphone and screen sharing. HSTS is left to the front proxy. If a new release breaks on the policy, set `BUSYPEOPLE_CSP_REPORT_ONLY=true` while it's fixed: the browser console lists what it would block.

## Running it

The image is public: no login. With `docker compose` (`compose.yaml`):

```yaml
services:
  web:
    image: ghcr.io/busypeopleapp/web:vX.Y.Z
    restart: unless-stopped
    ports:
      - "127.0.0.1:8080:8080"
    environment:
      BUSYPEOPLE_API_URL: https://api.example.com
      BUSYPEOPLE_APP_DOMAIN: example.com
    read_only: true
    tmpfs:
      - /tmp
    cap_drop: [ALL]
    security_opt:
      - no-new-privileges:true
```

`read_only` needs the `/tmp` tmpfs: the configuration and Caddy's own files go there.

## DNS

| Record            | Type      | Points to |
|-------------------|-----------|-----------|
| `example.com`     | A / AAAA  | the host  |
| `*.example.com`   | A / AAAA  | the host  |
| `api.example.com` | A / AAAA  | the host (covered by the wildcard, but explicit is clearer) |

## The front proxy

Workspaces are subdomains. With one wildcard certificate for them all, which Let's Encrypt only issues through a DNS challenge, Caddy needs your DNS provider's module: build it with [xcaddy](https://github.com/caddyserver/xcaddy) (`xcaddy build --with github.com/caddy-dns/<provider>`), or download it with the module from [caddyserver.com/download](https://caddyserver.com/download).

```caddyfile
{
	email admin@example.com
}

# The API: more specific, so it wins over the wildcard below.
api.example.com {
	tls {
		dns <provider> {env.DNS_API_TOKEN}
	}
	header Strict-Transport-Security "max-age=31536000; includeSubDomains"
	reverse_proxy 127.0.0.1:<api port>
}

example.com, *.example.com {
	tls {
		dns <provider> {env.DNS_API_TOKEN}
	}
	header Strict-Transport-Security "max-age=31536000; includeSubDomains"
	reverse_proxy 127.0.0.1:8080
}
```

Without a DNS provider's module, Caddy can make one certificate per workspace instead, the first time someone opens it: see the [Caddyfile of the server's example](https://github.com/busypeopleapp/server/blob/main/deployments/compose/Caddyfile).

The API must accept requests from `https://*.example.com` (CORS, `admin.example.com` included) and from `https://example.com` (the bare app domain reads the public settings to find where to send its visitors). The app domain must match the server's own configuration (`common.app_domain`).

## Releases and updates

Releases are published by the BusyPeople staff, with a workflow that writes the changelog then creates the tag: nobody tags by hand (see [Releases](../../CONTRIBUTING.md#releases)). The tag's `Publish` workflow checks that the tagged commit is on `main` (its code already passed lint, type-check and tests there, so they don't run again), builds the site and the image, checks the image, then tags it `vX.Y.Z` (the git tag as is) and `latest`.

To move your instance to a new release, set its version in `compose.yaml` on the host, then run `docker compose pull && docker compose up -d`.

To roll back, set the previous version and run the same commands.

## Building the image locally

```sh
pnpm build
docker build -f apps/web/docker/Dockerfile -t busypeople-web apps/web
docker run --rm -p 8080:8080 \
    -e BUSYPEOPLE_API_URL=https://api.example.com \
    -e BUSYPEOPLE_APP_DOMAIN=example.com \
    busypeople-web
```
