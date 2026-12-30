import type { ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { useBlockFocus } from '@busypeople/app/pages/workspace/docs/use-block-focus';
import { reminderHash } from '@busypeople/lib/documents/blocks';
import { RichTextEditor } from '@busypeople/ui/components/rich-text-editor';
import { TooltipProvider } from '@busypeople/ui/components/tooltip';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const LIST = '019dc42a-dcd6-71e8-b8bc-2237aaca3dc1';
const GONE = '019dc42a-dcd6-71e8-b8bc-2237aaca3dc2';
const DAY = '2026-12-03';

const line = (text: string, date?: Record<string, unknown>) => ({
    content: [
        { text, type: 'text' },
        ...(date ? [{ attrs: date, type: 'dateMention' }] : []),
    ],
    type: 'paragraph',
});

/** A long list in one block: the same day at line 5, then its reminder. */
const CONTENT = {
    content: [
        {
            attrs: { 'busypeople.id': LIST },
            content: Array.from({ length: 80 }, (_, i) => ({
                content: [
                    i === 5
                        ? line('Same day ', { date: DAY })
                        : i === 60
                          ? line('Reminded ', { date: DAY, remind: true })
                          : i === 70
                            ? line('At ten ', { date: DAY, time: '10:00' })
                            : line(`Line ${i}`),
                ],
                type: 'listItem',
            })),
            type: 'bulletList',
        },
    ],
    type: 'doc',
} as ComponentProps<typeof RichTextEditor>['value'];

function Page() {
    useBlockFocus();
    return (
        <RichTextEditor
            profile="page"
            readOnly
            value={CONTENT}
            onChange={() => undefined}
        />
    );
}

let root: Root;
let container: HTMLElement;

beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
});
afterEach(() => {
    root.unmount();
    container.remove();
});

/** The text of what is tinted. */
const tinted = () =>
    [...document.querySelectorAll<HTMLElement>('body *')]
        .filter((e) => getComputedStyle(e).animationName === 'block-focus')
        .map((e) => e.textContent);

function show(hash: string) {
    const router = createMemoryRouter([{ element: <Page />, path: '*' }], {
        initialEntries: [`/docs/d1${hash}`],
    });
    root.render(
        <TooltipProvider>
            <RouterProvider router={router} />
        </TooltipProvider>,
    );
}

describe('A link to a date of a page', () => {
    it('shows the line of the reminder, not its whole list', async () => {
        show(reminderHash({ block: LIST, date: DAY }));
        await vi.waitFor(() =>
            expect(tinted()).toEqual([expect.stringMatching(/^Reminded /)]),
        );
        await vi.waitFor(() => {
            const at = [...document.querySelectorAll('li')][60];
            const { bottom, top } = at.getBoundingClientRect();
            expect(top).toBeGreaterThan(0);
            expect(bottom).toBeLessThan(window.innerHeight);
        });
    });

    it('tells times apart', async () => {
        show(reminderHash({ block: LIST, date: DAY, time: '10:00' }));
        await vi.waitFor(() =>
            expect(tinted()).toEqual([expect.stringMatching(/^At ten /)]),
        );
    });

    it('finds it without its block, or once this one is gone', async () => {
        show(reminderHash({ block: GONE, date: DAY }));
        await vi.waitFor(() =>
            expect(tinted()).toEqual([expect.stringMatching(/^Reminded /)]),
        );
    });

    it('shows the block when the date is no longer in it', async () => {
        show(reminderHash({ block: LIST, date: '2027-01-01' }));
        await vi.waitFor(() => expect(tinted()).toHaveLength(1));
        expect(tinted()[0]).toContain('Line 0');
    });
});
