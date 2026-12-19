---
name: ui-testing
description: How React components and hooks are tested in this monorepo, with Storybook stories and play functions run by Vitest in a headless Playwright browser. Covers story file names and placement, imports from storybook/test, querying Radix portaled content (menus, dropdowns, dialogs), and when plain Vitest *.test.ts files are used instead. Use when writing, fixing or reviewing a story, a *.stories.tsx or stories.tsx file, a component test, or any test in packages/ui, packages/lib or packages/locales.
---

# UI testing

## Where tests go

- **UI components and hooks:** test with `play` functions in stories. Do not add a `*.test.tsx` file for a component.
- **Non-UI logic** (`packages/lib`, `packages/locales`): plain Vitest, `name.test.ts` next to `name.ts`.
- **What only `packages/app` can render** (its roots, such as `WorkspaceRoot` in `app-root.tsx`: `packages/ui` doesn't import `packages/app`, so no story can show them): `name.browser.test.tsx` next to it, rendered with `react-dom/client` and checked with Vitest's `expect`. The `browser` project of `packages/app/vitest.config.ts` runs them in headless Chromium; its `unit` project runs the plain `*.test.ts` files. Everything else in `packages/app` (pages, layouts) stays without component tests: put what can be tested in `packages/ui`, with a story.

## Story files

- Flat components in `packages/ui/src/components/ui/`: `name.stories.tsx` next to `name.tsx`.
- Folder components and hooks (`components/layout/<name>/`, `components/buttons/<name>/`, `hooks/<name>/`): `stories.tsx` next to `index.tsx`, or `<hook>.stories.tsx` next to the hook.
- Storybook picks up both patterns (`.storybook/main.ts`).

## Writing a story test

```tsx
import type { Meta, StoryObj } from '@storybook/react-vite';

import { expect, userEvent, within } from 'storybook/test';

export const OpensMenu: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: 'Open' }));

        // Radix portals render outside the canvas: query the document body
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByRole('menu')).toBeVisible();
    },
};
```

- Types come from `@storybook/react-vite`, not `@storybook/react`.
- `expect`, `userEvent`, `within`, `fn`, `waitFor` come from `storybook/test`.
- Menus, dropdowns, popovers, dialogs and tooltips are portaled: use `within(canvasElement.ownerDocument.body)` for them.
- Prefer role and accessible-name queries over test IDs.

## Running

| What                       | Command                                               |
|----------------------------|-------------------------------------------------------|
| All `@busypeople/ui` tests | `pnpm --filter @busypeople/ui test`                   |
| One file or folder         | `pnpm --filter @busypeople/ui exec vitest run <path>` |
| Storybook UI (port 5175)   | `pnpm storybook`                                      |
| `packages/lib` tests       | `pnpm --filter @busypeople/lib test`                  |
| `packages/app` tests       | `pnpm --filter @busypeople/app test` (`--project browser` for the roots) |

If a run fails with `browserType.launch: Executable doesn't exist`, Playwright was upgraded: run `pnpm --filter @busypeople/ui exec playwright install chromium`.

`@busypeople/ui` has a single Vitest project, `storybook`: every story runs in headless Chromium through Playwright. It has no jsdom or Testing Library setup, so a `*.test.tsx` file there is not run.
