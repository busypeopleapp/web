---
name: project-layout
description: Map of this pnpm and Turborepo React monorepo. Covers @busypeople/app (pages, layouts, router, platform), apps/web (the browser's entry point), the @busypeople/ui export paths (components, layout, buttons, navbar, hooks, lib), @busypeople/lib, locales, server and the shared eslint and tsconfig packages, plus the matching import aliases. Use when looking for where something lives, deciding where new code belongs, adding a page or route, or working out the import path for a module.
---

# Project layout

## Packages

| Path                    | Name                        | Holds                                                                 |
|-------------------------|-----------------------------|-----------------------------------------------------------------------|
| `apps/web`              | `@busypeople/web`           | The browser's entry point (Vite)                                      |
| `packages/app`          | `@busypeople/app`           | Pages, layouts, routes (React Router), shared with the desktop app    |
| `packages/ui`           | `@busypeople/ui`            | Components, layouts, hooks and providers (Radix, Tailwind 4), stories |
| `packages/lib`          | `@busypeople/lib`           | Non-UI utilities: assertions, i18n runtime, time, storage, strings…   |
| `packages/server`       | `@busypeople/server`        | OpenAPI spec and generated client (see the `api-client` skill)        |
| `packages/locales`      | `@busypeople/locales`       | Translation catalogs and locale scripts (see the `i18n` skill)        |
| `packages/eslintconfig` | `@busypeople/eslint-config` | Shared ESLint config and custom `cn()` rules                          |
| `packages/tsconfig`     | `@busypeople/tsconfig`      | Shared TypeScript configs                                             |
| `packages/githooks`     | `@busypeople/githooks`      | Git hook scripts run by husky (`.husky/`)                             |

## `packages/app/src`

- `app-root.tsx`: `AppRoot`, what an entry point renders: the platform, the providers, then `App`.
  It also exports `WorkspaceRoot`: the same providers, then the workspace's (`WorkspaceProviders` in `layouts/workspace-providers.tsx`, which the dashboard uses too), around content the platform renders itself instead of the pages, in a memory router at `/`. The desktop's call window renders `CallLayer layout="page"` in it, with `ring={false}`: calls don't ring there (no ringtone, no blinking title, `useCalls().incoming` stays null), they ring in the main window. Signed out, or in a locked or read-only workspace, it renders nothing. A link followed there only changes that router's location: the platform watches it (`useLocation()`) and opens the page in its main window.
  Several trees may run in one page: the desktop renders a hidden `WorkspaceRoot` (with `CallLayer` and `SystemNotifications`) for each workspace it keeps alive but doesn't show, next to the shown one's `AppRoot`. A platform whose trees share one origin passes:
  - `storageScope` (the workspace's id) to each, so their stored keys stay apart (device preferences such as the theme stay shared);
  - `setsTimeZone={false}` to the hidden ones, since Luxon's time zone is one for the whole page.

  Code that can run in several trees never keeps one workspace's things in module state: the debouncer of a provider is its own (`createDebounce()`), and module caches and clients are keyed by workspace.
- `App.tsx`: picks the route set (loading, unauthenticated, admin, authenticated) from the session state.
- `router.tsx` and `router/`: route definitions. Pages are lazy-loaded with `lazy()` from `@busypeople/app/router/lazy`.
- Creation pages use `new/<what>` under their scope, never `<things>/create`, so they can't collide with a slug or id segment: `/new/project`, `/projects/:projectSlug/new/task`, `/projects/:projectSlug/new/milestone`, `/instance/new/user`.
- `layouts/`: route wrappers around `@busypeople/ui` layouts (`single`, `dashboard`, `admin-dashboard`).
- `pages/`: one folder per area: `anonymous/` (login, loading), `workspace/`, `admin/`, `common/`.
- `platform/`: what differs between the browser and the desktop app, given by the entry point and read with `usePlatform()` from `@busypeople/app/platform/use`: which workspace is open (`host`), the addresses to share or go to (`pageURL`, `workspaceURL`, `instanceURL`), `openExternal`, `leave`, `reload`, `notify`, `setBadge`, `version`, `openCall` (optional: runs the calls elsewhere, the desktop's call window; `join`, `joinEvent` and `answer` of `useCalls` hand the call to it, nothing opened in the page; absent, calls run in the page), `ringing` (optional: told when a call starts ringing for the user in the page, with its chat and id, and with `null` once none rings any more, once per call; the desktop brings its window forward on the call's workspace so the incoming-call dialog is seen; never told where calls don't ring, `WorkspaceRoot ring={false}`), `severalWorkspaces` (optional, false when absent: the window shows several workspaces, as the desktop does, the one shown and the others alive behind it, so what rings across them names its workspace: `CallLayer` gives the workspace's name to the incoming-call dialog only then), and where the user's location is kept (`routing`: the browser's address, or a memory router). Pages never use `window.location`: go to a page with the router, read where the user is with `useLocation()` (`usePageLocation()` in `@busypeople/ui`, which knows no router). `AppRoot` also takes a `transport` (`@busypeople/ui/hooks/transport/context`), which sends the API requests and opens the realtime socket instead of the browser.
- Import alias: `@busypeople/app/*` → `packages/app/src/*`. Its `exports` cover every one of its source files (`./*` for the `.tsx` files, an entry per `.ts` or `index` file): they are generated, run `pnpm check-exports write` after adding, moving or removing a file, and `pnpm lint` checks them.

## `apps/web/src`

- `main.tsx`: the bootstrap: logger, mocks, then the app, the guests' pages (`guest-root.tsx`) or the way out of the bare app domain (`bare-domain.ts`).
- `web-platform.ts`: the browser's platform, which reads the workspace from the subdomain.
- `vault/`: the end-to-end encryption key vault (`e2ee-vault.html`).
- Import alias: `@busypeople/web/*` → `apps/web/src/*`.

## `@busypeople/ui` import paths

| Import                              | Resolves to                                  |
|-------------------------------------|----------------------------------------------|
| `@busypeople/ui/components/<name>`  | `src/components/ui/<name>.tsx`               |
| `@busypeople/ui/layout/<name>`      | `src/components/layout/<name>/index.tsx`     |
| `@busypeople/ui/buttons/<name>`     | `src/components/buttons/<name>/index.tsx`    |
| `@busypeople/ui/navbar/<name>`      | `src/components/navbar/<name>/index.tsx`     |
| `@busypeople/ui/backgrounds/<name>` | `src/components/backgrounds/<name>.tsx`      |
| `@busypeople/ui/hooks/<path>`       | `src/hooks/<path>.tsx`                       |
| `@busypeople/ui/lib/<name>`         | `src/lib/<name>.ts` (`cn` is in `lib/utils`) |

Other packages export `@busypeople/lib/<path>` → `src/<path>.ts` and `@busypeople/locales/<name>` → `src/<name>.ts`.

## Where new code goes

- A reusable component: `packages/ui/src/components/ui/`, with a story. A component file exports only components (and types), so Vite can hot-reload it: `cva` variants and helper functions go in `packages/ui/src/lib/`, contexts and hooks in `packages/ui/src/hooks/<name>/` (`context.tsx`, `use.tsx`). ESLint's `react-refresh/only-export-components` enforces it.
- A component used by one page only: next to that page in `packages/app/src/pages/`.
- Logic with no React: `packages/lib/src/`, with a `*.test.ts`.
- A new export path: add it to the package's `exports` in `package.json` (`@busypeople/app`'s are generated, see above). `pnpm lint` checks that every `@busypeople/*` import resolves through the `exports` of its package (`pnpm check-exports`), and the CI packs the packages and builds an app with them, as from npm (`pnpm check-packages`).
