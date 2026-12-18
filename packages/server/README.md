# @busypeople/server

API client generated from the OpenAPI specs using
[@openapitools/openapi-generator-cli](https://github.com/OpenAPITools/openapi-generator-cli)
with the `typescript-axios` generator.

The spec is committed as `openapi.yaml`. The generated code is gitignored and
never committed:

- `src/client/`: the API client (`openapi-generator-cli`, `openapitools.json`);
- `src/zod/`: one Zod schema per spec schema, for form validation
  ([`@hey-api/openapi-ts`](https://heyapi.dev/), `openapi-ts.config.ts`). The config
  adjusts the spec first: int64 fields become plain numbers, like in the client,
  and numeric string defaults become numbers.

`pnpm generate` at the monorepo root rebuilds both. Never edit them by hand.

## Prerequisites

The generator requires a **Java runtime** (JRE 11+).

### macOS (Homebrew)

```sh
brew install openjdk
sudo ln -sfn "$(brew --prefix openjdk)/libexec/openjdk.jdk" \
  /Library/Java/JavaVirtualMachines/openjdk.jdk
```

Verify with:

```sh
java -version
```

## Usage

Generate the client from the committed spec (`pnpm generate` at the root does it too):

```sh
pnpm --filter @busypeople/server generate
```

When the server API changes, refresh the spec, then regenerate. Fetch it from the
local dev server, which has the API changes you are working on:

```sh
SPECS_API_URL=https://localapi.busypeople.app/specs pnpm --filter @busypeople/server update-specs
pnpm --filter @busypeople/server generate
```

Without `SPECS_API_URL`, `update-specs` fetches the production spec,
`https://api.busypeople.app/specs`. It downloads with `curl` (which uses the
system trust store), which avoids Java SSL certificate issues with internal or
self-signed certificates. Commit the updated `openapi.yaml`.

## Importing

```ts
import { SomeApi } from '@busypeople/server/client/api';
```
