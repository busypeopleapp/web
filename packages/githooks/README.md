# @busypeople/githooks

Git hook scripts, run by [husky](https://typicode.github.io/husky/) from the
root `.husky/` directory. They are TypeScript files run directly by Node
(type stripping, Node 25+). `pnpm install` installs the hooks through the
root `prepare` script; git runs them from the repository, so changes apply
without reinstalling.

## commit-msg

`.husky/commit-msg` runs [commitlint](https://commitlint.js.org/) (root
`commitlint.config.ts`), then `src/commit-msg.ts`.

1. **Conventional Commits:** the header must be `type(scope1, scope2): subject`.
   Anything else fails the commit. Merge, revert, `fixup!`, `squash!` and
   `amend!` messages written by git are left alone.
2. **Valid scopes:** scopes must be in `VALID_SCOPES` (`src/scopes.ts`). An
   unknown scope fails the commit.
3. **Auto-fix:** each staged path is matched against `PATH_TO_SCOPE` and the
   hook rewrites the header:
    - adds the missing scopes;
    - removes the scopes no staged path needs, except `general`;
    - sorts them;
    - drops the parentheses when none is left (`chore: x`, never `chore(): x`).

    It prints what it changed. Only the header changes.
4. **Length:** the header must still fit in 100 characters once its scopes
   are fixed (commitlint checks it before). Shorten the subject if it doesn't.

When amending, the staged paths are compared with the parent of `HEAD`, so
`git commit --amend` keeps the scopes of the commit it replaces. Git doesn't
tell the commit-msg hook about amends: `.husky/prepare-commit-msg`
(`src/prepare-commit-msg.ts`) leaves a marker in the git directory for it.
With `--amend -m` (or `-F`), git doesn't tell prepare-commit-msg either: it
then reads the command line of the `git commit` running it, with `ps` (macOS,
Linux), and takes it for a plain commit where `ps` isn't there.

### Scopes

| Scope           | Paths                                                                                                                         |
|-----------------|-------------------------------------------------------------------------------------------------------------------------------|
| `api`           | `packages/server/**`                                                                                                          |
| `app`           | `packages/app/**`                                                                                                             |
| `documentation` | `README.md`, `**/README.md`, `**/*.mdx`, `CHANGELOG.md`, `LICENSE.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md` |
| `general`       | none: add it by hand, it is never removed                                                                                     |
| `lib`           | `packages/lib/**`                                                                                                             |
| `tooling`       | root config files, `.husky/**`, `.github/**`, `packages/{eslintconfig,githooks,tsconfig}/**`, `skills/**`, `AGENTS.md`… |
| `translations`  | `packages/locales/**`                                                                                                         |
| `ui`            | `packages/ui/**`                                                                                                              |
| `web`           | `apps/web/**`                                                                                                                 |

A path matching several globs needs all their scopes: `packages/ui/README.md`
needs `documentation` and `ui`. Every tracked path must map to a scope;
`src/scopes.test.ts` checks it, so a new top-level file needs a glob.

## pre-commit

`.husky/pre-commit` runs `src/pre-commit.ts`, then
[lint-staged](https://github.com/lint-staged/lint-staged):

1. **Branch:** refuses commits on `main` and `next`: every change goes through a
   pull request.
2. **Generated files:** refuses added, copied, modified or renamed files
   matching `GENERATED_GLOBS` (`src/generated.ts`). They are gitignored and
   rebuilt by `pnpm generate`; this catches a `git add -f`. Removing one from
   the index is allowed.
3. **Forbidden files:** refuses `CHANGELOG.md`, which a workflow
   regenerates after each merge.
4. **lint-staged:** runs `eslint --fix` on the staged files, with the
   `.lintstagedrc.json` closest to each file, and `pnpm license-check` when
   `pnpm-lock.yaml` is staged (root `.lintstagedrc.mjs`).

## pre-push

`.husky/pre-push` refuses pushes to `main` and `next` and suggests
`gh pr create --fill`. GitHub protects them too; the hook only fails
earlier.

## check-generated

`pnpm check-generated` (run by `pnpm lint` and CI) fails when a file matching
`GENERATED_GLOBS` is tracked, which catches commits made with `--no-verify`.

## Package exports

Installed from npm, a `@busypeople/*` import resolves through the `exports`
of its package only: no tsconfig `paths` or Vite alias helps there.

- **`pnpm check-exports`** (run by `pnpm lint`) fails when an import of the
  repository (tests and stories aside) matches no entry of its package's
  `exports`, or one pointing at a missing file. It also fails when the
  exports of `@busypeople/app` (`GENERATED_EXPORTS`) differ from those
  generated from its sources: `./*` for the `.tsx` files, an entry per `.ts`
  or `index` file. **`pnpm check-exports write`** regenerates them.
- **`pnpm check-packages`** (run by CI) packs the published packages,
  installs them in an app of their own, as from npm, and type-checks and
  builds it. It catches what the exports check can't: a type or stylesheet
  package a shipped file needs but only declared as a devDependency. It
  needs `pnpm generate` and the network.

## Licenses

`src/licenses.ts` reads the production dependencies of the web app with
`pnpm licenses list --prod` and:

- **`pnpm license-check`** (run by `pnpm lint` and CI) fails on any license
  outside `ALLOWED_LICENSES`: forbidden or restricted ones (GPL, AGPL,
  LGPL…) and unknown ones. Reciprocal MPL-2.0 is allowed. In an SPDX
  expression, one allowed side of an `OR` is enough and every side of an
  `AND` must be allowed. A package without a precise SPDX identifier gets a
  `LICENSE_OVERRIDES` entry for its exact version, only after reading its
  license file. It also fails on a package that ships no license text: add
  its text, from its README or repository, to `src/license-texts/` and
  `LICENSE_TEXTS`.
- **`pnpm licenses:save`** (run by `pnpm build`) writes
  `apps/web/dist/THIRD_PARTY_LICENSES.md` with each package's license, source
  and license or `NOTICE` files, and those of the data copied in the sources
  (`BUNDLED_DATA`: add an entry, with its license in `src/license-texts/`,
  for any new one). It writes the same list in `licences.json`, for the
  app's Licenses page.
- **`licenceList()`** makes that list from any `pnpm licenses list --prod
  --json`: the desktop app calls it for its own packages, and adds its Go
  modules.

A package's `devDependencies` are not shipped: keep test and build tools out
of `dependencies`, or they are checked and listed as shipped code.

## Tests

```sh
pnpm --filter @busypeople/githooks test
```

`testdata/<case>/` holds one commit-msg case: `staged.txt` (the staged
paths), `message.txt`, and either `message.golden` (the expected message) or
`error.golden` (the expected error).
