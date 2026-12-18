---
name: api-client
description: The generated BusyPeople REST API client (@busypeople/server, OpenAPI typescript-axios) and how the web app calls it through useAPI and the useQuery hooks in @busypeople/ui/hooks/api. Use when calling a backend endpoint, importing types from @busypeople/server/client/api, when an endpoint or model is missing or out of date, or when asked to regenerate the API client.
---

# API client

## Calling the API

- Get the API instances from the hook: `const { projects } = useAPI();` with `useAPI` from `@busypeople/ui/hooks/api/use`.
- Import request and response types from `@busypeople/server/client/api`.
- For reads, use the hooks next to `useAPI`: `use-query.tsx`, `use-query-all.tsx` (every page), `use-query-paginated.tsx`. Each has a `.mdx` doc in `packages/ui/src/hooks/api/`.

## Regenerating

- Never edit or commit `packages/server/src/client/` or `packages/server/src/zod/` (Zod schemas, for forms: see the `forms` skill): they are generated from the committed spec, `packages/server/openapi.yaml`, and gitignored. `pnpm generate` rebuilds them.
- When the server API changes, refresh the spec, then regenerate:

  ```sh
  SPECS_API_URL=https://localapi.busypeople.app/specs pnpm --filter @busypeople/server update-specs
  pnpm --filter @busypeople/server generate
  ```

  `SPECS_API_URL` points at the local dev server, which has the API changes being worked on. Without it, the spec comes from production (`https://api.busypeople.app/specs`). Commit `openapi.yaml`, never `src/client/`.
- The generator needs a Java runtime (JRE 11+), for example `brew install openjdk`.
- After regenerating, run `pnpm type-check` to find call sites that broke.
