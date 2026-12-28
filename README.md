<p align="center">
  <img src=".github/assets/logo.svg" alt="BusyPeople" width="120">
</p>

<h1 align="center">BusyPeople Web</h1>

<p align="center">
  <a href="https://github.com/busypeopleapp/web/actions/workflows/checks.yml"><img src="https://github.com/busypeopleapp/web/actions/workflows/checks.yml/badge.svg?branch=next" alt="Checks"></a>
  <a href="https://github.com/busypeopleapp/web/releases/latest"><img src="https://img.shields.io/github/v/release/busypeopleapp/web" alt="Latest release"></a>
  <a href="https://www.npmjs.com/org/busypeople"><img src="https://img.shields.io/npm/v/@busypeople/ui?label=%40busypeople%2Fui" alt="npm"></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License"></a>
</p>

The web app of BusyPeople, an open source workspace for teams that you can host yourself: projects and tasks, documents, chats, calls and calendars in one place. You can use it, deploy it, change it and contribute to it under the [MIT License](LICENSE.md).

This repository holds the web app and its shared packages. It needs the API server, which is in [`busypeopleapp/server`](https://github.com/busypeopleapp/server).

- **Run your own instance:** follow the server's [Docker Compose example](https://github.com/busypeopleapp/server/blob/main/deployments/compose/README.md), which runs the web app too. To run the web app's image on its own, see [Deploying the web app](apps/web/DEPLOYMENT.md).
- **Develop:** follow [Getting Started](#getting-started), then read [CONTRIBUTING.md](CONTRIBUTING.md).

## Structure

```
├── apps/
│   └── web/              → The web app's entry point (browser bootstrap, guest pages' root, key vault)
├── packages/
│   ├── app/              → The app's pages, layouts and routes
│   ├── ui/               → Shared UI component library
│   ├── lib/              → Shared business logic & utilities
│   ├── server/           → API client (OpenAPI codegen)
│   ├── locales/          → i18n locale files & tooling
│   ├── githooks/         → Git hook scripts (commit messages, pre-commit checks)
│   ├── tsconfig/         → Shared TypeScript configs
│   └── eslintconfig/     → Shared ESLint config & custom rules
```

## Apps

| App        | Package           | Description        |
| ---------- | ----------------- | ------------------ |
| `apps/web` | `@busypeople/web` | The web client: renders `@busypeople/app` in a browser |

## Packages

| Package                 | Name                        | Description                                                                                             |
| ----------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------- |
| `packages/app`          | `@busypeople/app`           | Pages, layouts and routes, shared by the web client and the desktop app                                 |
| `packages/ui`           | `@busypeople/ui`            | Component library built on Radix UI, Tailwind CSS 4, Framer Motion. Tested via Storybook play functions |
| `packages/lib`          | `@busypeople/lib`           | Shared utilities — i18n (Jed), datetime (Luxon), logging (tslog), UUID, transliteration                 |
| `packages/server`       | `@busypeople/server`        | API client and Zod schemas generated from the committed OpenAPI spec                                    |
| `packages/locales`      | `@busypeople/locales`       | Locale management — compile, create, and update PO translation files                                    |
| `packages/tsconfig`     | `@busypeople/tsconfig`      | Shared `base.json` and `react.json` TypeScript configs                                                  |
| `packages/eslintconfig` | `@busypeople/eslint-config` | ESLint flat config with TypeScript, React, Perfectionist, and custom rules                              |
| `packages/githooks`     | `@busypeople/githooks`      | Git hooks: commit message scopes, pre-commit checks, `check-generated`                                  |

## Tech Stack

- **Runtime:** React 19, TypeScript 6 and 7 side by side (see [TypeScript](#typescript))
- **Bundler:** Vite 8
- **Styling:** Tailwind CSS 4, Radix UI
- **Routing:** React Router 8
- **Forms:** React Hook Form + Zod
- **Animation:** Framer Motion
- **Testing:** Vitest, Storybook 10, Playwright
- **Package Manager:** pnpm 12
- **Build Orchestration:** Turborepo

## Getting Started

### Prerequisites

- Node.js 25 (see `.nvmrc`)
- pnpm 12+
- A Java runtime (JRE 11+) for the API client generator, for example `brew install openjdk`

### Install

After cloning:

```bash
# Installs the dependencies and the git hooks, then generates the API client
# and the compiled translations
pnpm bootstrap

# Browser used by the Storybook tests (run again after a Playwright upgrade)
pnpm --filter @busypeople/ui exec playwright install chromium
```

`pnpm install` alone installs the git hooks too. Generated files are never committed: run `pnpm generate` again after pulling changes to `packages/server/openapi.yaml` or to the `.po` files.

### TypeScript

Each package installs two TypeScript versions:

| Dependency           | Resolves to                              | Used by                                                         |
| -------------------- | ---------------------------------------- | --------------------------------------------------------------- |
| `typescript`         | TypeScript 6 (`@typescript/typescript6`) | typescript-eslint and Storybook, which need the JS compiler API |
| `@typescript/native` | TypeScript 7 (`typescript@7`)            | The `tsc` binary, so `pnpm type-check`                          |

TypeScript 7 does not ship the JS compiler API yet, and typescript-eslint only supports `typescript <6.1`. Do not point `typescript` at version 7 until typescript-eslint supports it natively ([typescript-eslint#10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940)).

### Development

```bash
# Start the web app against your local server (see Local HTTPS below)
BUSYPEOPLE_APP_DOMAIN=local.busypeople.app BUSYPEOPLE_API_URL=https://localapi.busypeople.app pnpm --filter @busypeople/web dev

# Start Storybook (UI components)
pnpm storybook
```

### Local HTTPS

Each workspace is a subdomain, and browsers only open `.app` domains over HTTPS, so development needs a local HTTPS proxy. `local.busypeople.app`, `*.local.busypeople.app` and `localapi.busypeople.app` already resolve to `127.0.0.1`: there is no DNS nor `/etc/hosts` to set up. With [Caddy](https://caddyserver.com/docs/install) (`brew install caddy`), run the example in [`apps/web/dev/Caddyfile`](apps/web/dev/Caddyfile) from the repository root:

```bash
caddy run --config apps/web/dev/Caddyfile
```

The first time, Caddy asks for your password to trust its local certificate authority. Restart your browser after it. Firefox may need `nss` first (`brew install nss`). On Linux, allow Caddy to use port 443 with `sudo setcap cap_net_bind_service=+ep "$(which caddy)"`.

| Address                                | Goes to                       |
| -------------------------------------- | ----------------------------- |
| `https://admin.local.busypeople.app/`  | The instance's own pages      |
| `https://<slug>.local.busypeople.app/` | A workspace                   |
| `https://localapi.busypeople.app/`     | The API server, on port 8000  |

The bare `https://local.busypeople.app/` only keeps the key vault: anything else there sends you to the `common.root_redirect` public setting.

The server must know these addresses. In the `.env` of [`busypeopleapp/server`](https://github.com/busypeopleapp/server/blob/main/CONTRIBUTING.md#set-up):

```bash
REST_PUBLIC_URL=https://localapi.busypeople.app
CORS_ORIGINS="https://local.busypeople.app,https://*.local.busypeople.app"
```

Then answer `local.busypeople.app` when its first-time setup (`go run cmd/server/main.go init`) asks for the app domain.

### Code Quality

```bash
# Type-check all packages
pnpm type-check

# Lint all packages (also checks generated files and dependency licenses)
pnpm lint

# Lint and auto-fix
pnpm lint:fix

# Run all tests
pnpm test
```

### Build

```bash
# Build all apps and packages, with apps/web/dist/THIRD_PARTY_LICENSES.md
pnpm build

# Build a specific app
pnpm --filter @busypeople/web build
```

### Generated files

`pnpm generate` rebuilds every generated file: the API client
(`packages/server/src/client/`), its Zod schemas (`packages/server/src/zod/`) and the compiled translations
(`packages/locales/src/generated/`). They are gitignored. The pre-commit hook
refuses them and `pnpm lint` fails if one is tracked.

### API Client

```bash
# Refresh the committed OpenAPI spec from the local dev server, then regenerate
SPECS_API_URL=https://localapi.busypeople.app/specs pnpm --filter @busypeople/server update-specs
pnpm --filter @busypeople/server generate
```

### Locales

```bash
# Extract translatable strings and merge them into the .po files
pnpm run update-locales

# Compile locale files
pnpm --filter @busypeople/locales compile
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: fork the project, work on a branch and open a pull request to `next`; `next` (the next release) and `main` (released code) are protected, a maintainer must approve it and its checks (`pnpm generate`, then `pnpm lint`, `pnpm type-check` and `pnpm test`) must pass before merging, and a workflow regenerates `CHANGELOG.md` after each merge.

Only BusyPeople maintainers publish releases; contributors have nothing to do for them. A release is a run of the `Release` workflow, which releases `next` and moves `main` to it (`gh workflow run release.yml -f version=vX.Y.Z`), never a tag pushed by hand: it writes the version's changelog, commits it and tags that commit. The tag runs the `Publish` workflow: the static site (attached to the GitHub release), the image `ghcr.io/busypeopleapp/web`, and the npm packages.

The changelog and release workflows commit to `next`, move `main` and tag as the organization's release bot GitHub App (`RELEASE_BOT_CLIENT_ID` variable and `RELEASE_BOT_PRIVATE_KEY` secret), the only actor allowed past the protection of `next` and `main`.

### The next branch

`next` gathers the next release, and `main` only holds released code. Branch from `next` and open your pull request into it; only a hotfix starts from `main`. Merging into `next` releases nothing. See [CONTRIBUTING.md](CONTRIBUTING.md#releases) for releases, and the [`next-branch` skill](skills/next-branch/SKILL.md) for a summary, with the versions of our other packages each branch accepts.

### npm packages

Every package of `packages/` is public on npm under `@busypeople/` (`@busypeople/ui`, `@busypeople/lib`, `@busypeople/server`, `@busypeople/locales`, `@busypeople/app`, and the `eslint-config`, `tsconfig` and `githooks` tooling), at the version of the release, so other apps can use them. They ship their TypeScript sources, generated code included: use them from a bundler that compiles TypeScript (Vite, for example). The `Publish` workflow stages them with npm's trusted publishing, with provenance, once the `NPM_PUBLISH` variable is `true`: each version waits on npmjs.com until a maintainer approves it (`npm stage approve`, with two-factor), and only then can it be installed. Those of a commit of `next` are published on demand and without that approval, at a version of their own (`1.14.1-staging.g…`, see [Releases](CONTRIBUTING.md#releases)).

## Configuration

The app reads its configuration at start from `/.well-known/busypeople.json`, on whatever host it is served from: `{"api_url":"https://api.example.com","app_domain":"example.com","version":"v1.2.3"}`. Other clients, such as the command line app, read the same file to find the API from any address of the app. The Docker image writes it when the container starts, from environment variables, so a deployment needs no rebuild (see [Deploying the web app](apps/web/DEPLOYMENT.md)). In development and in `pnpm build`, Vite serves and writes it from the same variables (see [Local HTTPS](#local-https)):

| Field        | Variable                | Default                      | Description        |
| ------------ | ----------------------- | ---------------------------- | ------------------ |
| `app_domain` | `BUSYPEOPLE_APP_DOMAIN` | `busypeople.app`             | Application domain |
| `api_url`    | `BUSYPEOPLE_API_URL`    | `https://api.busypeople.app` | API base URL       |
| `version`    | `BUSYPEOPLE_VERSION`    | `dev`                        | The app's version  |

## How it's built

On [our technical blog](https://blog.busypeople.app/en/): [One set of React pages, two apps](https://blog.busypeople.app/en/same-pages-web-and-desktop/), how this app and the [desktop app](https://github.com/busypeopleapp/desktop) share their pages.

## License

This project is licensed under the [MIT License](LICENSE.md).

Third-party packages keep their own license. `pnpm build` collects the license
texts and `NOTICE` files of every package the web app ships into
`apps/web/dist/THIRD_PARTY_LICENSES.md`, so the tag build artifact carries them,
and into `licences.json` next to it, which the app's Licenses page shows.
`pnpm lint` and CI fail on forbidden, restricted (GPL, AGPL, LGPL) or unknown
dependency licenses; reciprocal ones (MPL) are allowed. The rules and the
reviewed exceptions are in [`packages/githooks/src/licenses.ts`](packages/githooks/src/licenses.ts).
