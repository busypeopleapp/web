# Contributing

Thanks for helping with the Community web app. This guide covers setting up the project, the rules every change follows, and how a change gets merged.

By contributing, you agree that your contributions are licensed under the project's [MIT License](LICENSE.md).

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md). To report a security vulnerability, don't open an issue: follow the [security policy](SECURITY.md).

## Set up

You need:

- Node.js, at the version in [`.nvmrc`](.nvmrc)
- pnpm, at the version in [`package.json`](package.json) (`packageManager`)
- A Java runtime (JRE 11+), for the API client generator
- GNU gettext (`msginit`, `msgmerge`), only to update translations
- [Caddy](https://caddyserver.com/docs/install), for HTTPS in local development
- [`gh`](https://cli.github.com), the GitHub CLI, to open pull requests from the terminal (optional)

To see your changes in the app, you also need a running [server](https://github.com/busypeopleapp/server/blob/main/CONTRIBUTING.md#set-up). Storybook and the tests don't.

Fork the [project](https://github.com/busypeopleapp/web) on GitHub, then clone your fork and keep a link to the original, named `upstream`:

```sh
git clone https://github.com/<your username>/web.git
cd web
git remote add upstream https://github.com/busypeopleapp/web.git
```

Then, from that clone:

```sh
pnpm bootstrap                                                 # install deps and the git hooks, generate code
pnpm --filter @busypeople/ui exec playwright install chromium  # browser for the Storybook tests
```

Start the local HTTPS proxy in one terminal:

```sh
caddy run --config apps/web/dev/Caddyfile
```

and the app in another, then open <https://admin.local.busypeople.app/>:

```sh
BUSYPEOPLE_APP_DOMAIN=local.busypeople.app BUSYPEOPLE_API_URL=https://localapi.busypeople.app pnpm --filter @busypeople/web dev
```

The README explains the [local addresses and the server's settings for them](README.md#local-https), and the app's [configuration](README.md#configuration).

### Generated files

The API client (`packages/server/src/client/`), its Zod schemas (`packages/server/src/zod/`) and the compiled translations (`packages/locales/src/generated/`) are not in git. `pnpm generate` rebuilds them. Run it after cloning (`pnpm bootstrap` does) and after pulling changes to `packages/server/openapi.yaml` or to the `.po` files: until then the code doesn't type-check and your editor reports missing modules. Never edit or commit generated files; the hooks and CI reject them.

## Make a change

Two branches are protected, and nobody commits or pushes to them directly:

- `next`, the default branch, gathers the changes of the next release: every pull request targets it;
- `main` holds released code only. The `Release` workflow moves it to the released commit of `next`; the only pull requests into `main` are hotfixes of the last release, made by maintainers.

Every change goes through a pull request to `next`, from a branch of your fork.

```sh
git fetch upstream
git switch -c my-change --no-track upstream/next
# … edit, then check …
pnpm lint && pnpm type-check && pnpm test
git commit -m "feat: add the thing"
git push -u origin my-change
```

Then open the pull request, from the link `git push` prints or from your fork's page on GitHub, with `next` of `busypeopleapp/web` as its base (the default). Leave "Allow edits by maintainers" checked, so that a maintainer can help on your branch.

Maintainers, who can push to the project, work on a branch of the project itself, without a fork: `git push -u origin my-change`, then `gh pr create --fill`.

Before opening the pull request:

- `pnpm lint`, `pnpm type-check` and `pnpm test` pass.
- Package READMEs and Storybook docs are up to date with the behavior they document.
- If you added or changed user-facing text: `pnpm run update-locales`, then complete the French translations in `packages/locales/locales/fr_FR/default.po`.
- If the server API changed: refresh `packages/server/openapi.yaml` and regenerate the client (see the [`@busypeople/server` README](packages/server/README.md)).

The code rules (`cn()` for every class name, no relative imports, translatable text through `useI18N` with string literals only, UI tests as Storybook play functions…) are in [`AGENTS.md`](AGENTS.md), with details per topic in [`skills/`](skills/). They apply to humans and AI agents alike.

## AI-assisted contributions

You may use AI tools (coding agents, assistants, code completion) to contribute: we use them ourselves and welcome what they help you build. We only ask that you say so.

- **Say it in the pull request.** Tick the matching box of the pull request template and name the tool and model.
- **Keep the attribution in your commits.** Keep the `Co-Authored-By:` trailer your tool adds (Claude Code, for example, adds `Co-Authored-By: Claude <noreply@anthropic.com>`), or add one yourself. The `commit-msg` hook keeps trailers.
- **You stay the author.** Read, understand and test every line before you open the pull request, and be ready to explain it in review. Only submit what you have the right to contribute under this project's MIT license: generated code must not copy code under another license.

Why: AI-written code fails in its own ways (plausible but wrong API calls, invented functions or options, missed edge cases, changes broader than asked), so knowing where it is tells the reviewer where to look harder. It also keeps the project's history honest, in the spirit of the transparency the EU AI Act asks for AI-generated content. A pull request whose AI assistance is obvious but undisclosed may be closed.

## Commit messages

Messages follow [Conventional Commits](https://www.conventionalcommits.org/): `type(scope1, scope2): description`, for example `fix(web): reject empty board names`.

You don't need to get the scopes right: the `commit-msg` hook sets them from the files you staged, adding missing ones and removing unneeded ones, and tells you what it changed. The allowed scopes and the path mapping are in the [`@busypeople/githooks` README](packages/githooks/README.md). A message that isn't a conventional commit, or names an unknown scope, is refused.

## Git hooks

`pnpm install` installs the hooks from [`.husky/`](.husky/). They refuse:

- commits and pushes on `main` and `next`;
- generated files;
- edits to `CHANGELOG.md`;

and lint what you staged: code with ESLint (which also formats it with Prettier), and dependency licenses with `pnpm license-check` when `pnpm-lock.yaml` changes. Details in the [`@busypeople/githooks` README](packages/githooks/README.md).

## Review and merge

Every push to a pull request runs the `Checks` workflow ([`.github/workflows/checks.yml`](.github/workflows/checks.yml)): `pnpm generate`, then `pnpm lint`, `pnpm type-check` and `pnpm test`. Lint also fails on badly formatted code, on a tracked generated file, or if a dependency's license is forbidden, restricted (GPL, AGPL, LGPL) or unknown. It also checks that the repository depends on our other repositories only through published versions ([`.github/scripts/check-dependencies.sh`](.github/scripts/check-dependencies.sh)): releases on `main`, and also versions of a commit of `next` on `next`.

The first pull request of a new contributor waits for a maintainer to approve its workflow run. A pull request is merged by a maintainer, once a maintainer approved it and its checks succeed. It lands on `next` as one squashed commit, titled after the pull request: give it a conventional commit title (`feat(calendars): ...`), it appears in the changelog.

## Changelog

Never edit [`CHANGELOG.md`](CHANGELOG.md) by hand. After each merge, the `Changelog` workflow regenerates it from the commit messages and commits it to `next` without running the checks.

## Releases

Releases are the responsibility of the BusyPeople staff. Contributors don't make them: don't create tags, change a version or write a changelog entry in a pull request. Your change ships with the next release after it's merged.

Maintainers never tag a release by hand either: the changelog at the tag would still list its changes under "Unreleased". Run the `Release` workflow instead, with the new version. It releases `next`:

```sh
gh workflow run release.yml -f version=v1.2.3
```

It checks the version (`vX.Y.Z`, not tagged yet), regenerates `CHANGELOG.md` with that version's section dated today, commits it to `next` (`docs(documentation): changelog of v1.2.3`), fast-forwards `main` to that commit, then tags it. The tag runs the `Publish` workflow, which builds and publishes the release: the image (made from the one the `Staging image` workflow built of the same code, when there is one: only the version changes), the npm packages and the GitHub release.

An app that needs the npm packages before a release can use those of a commit of `next`. They are published on demand only, for the latest commit by default:

```sh
gh workflow run staging-npm.yml --ref next
```

The version is the next patch marked with the commit, like `1.14.1-staging.ge94dc92`, under the dist-tag `staging`: `latest` never moves. Unlike a release, it needs no approval on npmjs.com. The version must not go into a release of the app that uses it.

A hotfix of the last release starts from `main`: branch from it (`git switch -c hotfix/my-fix --no-track upstream/main`), open a pull request to `main`, merge it, then release from `main` (`gh workflow run release.yml -f version=v1.2.4 -f from=main`). The workflow then merges `main` back into `next` itself, with a merge commit, and pushes it; `next` keeps its own `CHANGELOG.md`, which the `Changelog` workflow regenerates.

If that merge conflicts, the `Release` run fails after the release is published, and lists the files in conflict. An organization admin, whom the protection of `next` lets through, then merges by hand:

```sh
git fetch upstream
git switch -c merge-main --no-track upstream/next
git merge --no-ff --no-commit upstream/main
git checkout HEAD -- CHANGELOG.md
# ... resolve the other conflicts, git add them, then ...
git commit -m "chore: merge v1.2.4 back into next"
git push --no-verify upstream HEAD:next
```

It must stay a merge commit, never squashed, or `main` can't fast-forward to `next` at the next release. A release from `next` refuses to run while `main` has commits `next` lacks.

The images of commits of `next` that the `Staging image` workflow builds (`staging-<first 7 characters of the commit>`) don't pile up: the `Clean images` workflow looks at them each Monday, and keeps the 20 newest of each package. It only lists the others, until the repository variable `CLEAN_IMAGES` is `true`. It never touches a release.

## Dependencies and third-party code

- New dependencies must pass `pnpm license-check`: permissive (MIT, BSD, Apache-2.0…) and reciprocal (MPL-2.0) licenses are fine; GPL, AGPL, LGPL and unlicensed packages are not. `pnpm build` ships their license texts in `apps/web/dist/THIRD_PARTY_LICENSES.md`.
- Keep test and build tools in `devDependencies`: anything in `dependencies` counts as shipped code.
