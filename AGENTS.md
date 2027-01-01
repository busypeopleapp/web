# AGENTS.md

Guidance for AI coding agents working in this repository. The rules below always apply. Topic details live in skills under [`skills/`](skills/) (exposed to Claude Code through the `.claude/skills` symlink); read the matching skill before working on that topic.

## Commands

| Task            | Command                                                                                                                                                                                                |
|-----------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Install         | `pnpm bootstrap` (install + generate), then `pnpm --filter @busypeople/ui exec playwright install chromium`                                                                                            |
| Generate        | `pnpm generate`: API client, compiled translations and the bundled models (needs internet)                                                                                                             |
| Dev server      | `pnpm dev`, behind the local HTTPS proxy (see "Local HTTPS" in `README.md`): instance pages at https://admin.local.busypeople.app/, workspaces at https://<slug>.local.busypeople.app/ (not localhost) |
| Type-check      | `pnpm type-check`, or `pnpm --filter <pkg> type-check`                                                                                                                                                 |
| Lint and format | `pnpm lint:fix`, or `pnpm --filter <pkg> exec eslint --fix <files>`. `pnpm lint` also checks generated files, dependency licenses and unused code (`pnpm knip`)                                        |
| Test            | `pnpm test`, or `pnpm --filter <pkg> test`                                                                                                                                                             |
| Storybook       | `pnpm storybook` (port 5175)                                                                                                                                                                           |
| Translations    | `pnpm run update-locales`, then `pnpm --filter @busypeople/locales compile`                                                                                                                            |
| API client      | `SPECS_API_URL=https://localapi.busypeople.app/specs pnpm --filter @busypeople/server update-specs`, then `pnpm generate`                                                                              |

## Always-on rules

- **Workflow:** never commit or push on `main` or `next`; the hooks and GitHub refuse it. Work on a branch, push it (to your fork, unless you are a maintainer), open a pull request to `next` of `busypeopleapp/web` (the default branch, which gathers the next release; `main` only holds released code and takes hotfix pull requests from maintainers). Its checks (generate, lint, type-check, test) must pass and a maintainer must approve it before merging. Commit messages are one line, `type(scope1, scope2): subject` (scopes in `packages/githooks`). Never edit `CHANGELOG.md`: a workflow regenerates it after each merge. Never create a tag: releases are made by the BusyPeople staff, with a workflow (see `CONTRIBUTING.md`).
- **AI disclosure:** every commit you write ends with your `Co-Authored-By:` trailer, and every pull request description you write follows `.github/pull_request_template.md`, all its sections filled in, "AI assistance" included (`gh pr create` skips the template: pass it filled in with `--body-file`). Never remove a trailer or present your work as purely human (see the `ai-contributions` skill).
- **Generated files:** never edit or commit `packages/server/src/client/`, `packages/server/src/zod/`, `packages/locales/src/generated/`, the models in `packages/ui/src/assets/call-effects/` (downloaded and checked by `packages/ui/scripts/fetch-models.ts`) or the copy of MediaPipe next to them (made by `packages/ui/scripts/patch-mediapipe.ts`), or `packages/ui/src/lib/pdf-cmaps.ts` (the list of PDF.js's character maps, made by `packages/ui/scripts/list-cmaps.ts`). They are gitignored; `pnpm generate` rebuilds them all. Run it after cloning and after pulling changes to `packages/server/openapi.yaml` or the `.po` files. The pre-commit hook and `pnpm lint` reject them. Never add a `msgid` to a `.po` file by hand (see the `i18n` and `api-client` skills).
- **`cn()`:** every `className` goes through `cn()` from `@busypeople/ui/lib/utils`, one class per argument, even for a single class.
- **Imports:** no relative imports. Use the `@busypeople/<pkg>/…` aliases (`@busypeople/app/*` inside `packages/app`, `@busypeople/web/*` inside `apps/web`).
- **Forms:** React Hook Form, a Zod schema derived from the generated one (`@busypeople/server/zod/zod.gen`) and the `Form*` components of `@busypeople/ui/components/form`. Never `useState` for field values, validation or field errors (see the `forms` skill).
- **User-facing text:** always through the `useI18N` functions, with string literals only.
- **Product name:** write it `BusyPeople` in every text, translation, title, label and doc. Never "Busy People" or a lowercase "busypeople" (the `@busypeople/*` packages, domains and file names are identifiers, not text).
- **Tests:** UI components and hooks are tested with `play` functions in colocated stories, never `*.test.tsx`. Plain Vitest `*.test.ts` is for non-UI logic only. One exception: what only `packages/app` can render (its roots, such as `WorkspaceRoot`, which no story in `packages/ui` can import) is tested in `*.browser.test.tsx` next to it, run by Vitest in headless Chromium (`browser` project of `packages/app/vitest.config.ts`).
- **TypeScript:** `typescript` is TS 6 (`npm:@typescript/typescript6`, needed by typescript-eslint and Storybook) and `tsc` is TS 7 (`@typescript/native`). Never update `typescript` to 7.
- **Before finishing:** run ESLint with `--fix` (it also applies Prettier: 4 spaces, single quotes) and `type-check` on every package you touched.

## Skills

| Skill                                                  | Read it when                                                     |
|--------------------------------------------------------|------------------------------------------------------------------|
| [`i18n`](skills/i18n/SKILL.md)                         | Adding user-facing text or updating translations                 |
| [`ui-testing`](skills/ui-testing/SKILL.md)             | Writing or fixing stories, play functions or tests               |
| [`api-client`](skills/api-client/SKILL.md)             | Calling the backend or regenerating `@busypeople/server`         |
| [`project-layout`](skills/project-layout/SKILL.md)     | Finding where code lives, adding a page, route or package export |
| [`forms`](skills/forms/SKILL.md)                       | Creating, changing or migrating a form, its validation or errors |
| [`ai-contributions`](skills/ai-contributions/SKILL.md) | Committing, or opening or describing a pull request              |
| [`next-branch`](skills/next-branch/SKILL.md)           | Starting a branch or a hotfix, or requiring our other packages   |
