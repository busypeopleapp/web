import { useState } from 'react';

import { refusedAttributes } from '@busypeople/lib/documents/schema';
import {
    type IRichTextEditorProps,
    RichTextEditor,
    type RichTextEditorValue,
} from '@busypeople/ui/components/rich-text-editor';
import { editorExtensions } from '@busypeople/ui/lib/rich-text-extensions';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { getSchema } from '@tiptap/core';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof RichTextEditor> = {
    args: {
        files: false,
        onChange: fn(),
        profile: 'page',
        value: null,
    },
    component: RichTextEditor,
    decorators: [
        (Story) => (
            <div className={cn('w-160')}>
                <Story />
            </div>
        ),
    ],
    title: 'UI/RichTextEditor/Blocks',
};

export default meta;
type Story = StoryObj<typeof RichTextEditor>;

const Harness = ({
    onChange,
    ...rest
}: Omit<IRichTextEditorProps, 'value' | 'onChange'> & {
    onChange?: IRichTextEditorProps['onChange'];
}) => {
    const [value, setValue] = useState<RichTextEditorValue | null>(null);
    return (
        <RichTextEditor
            {...rest}
            value={value}
            onChange={(doc) => {
                setValue(doc);
                onChange?.(doc);
            }}
        />
    );
};

const lastDoc = (onChange: IRichTextEditorProps['onChange']) =>
    (onChange as ReturnType<typeof fn>).mock.calls.at(-1)?.[0] as
        RichTextEditorValue | undefined;

const editable = (canvasElement: HTMLElement) =>
    canvasElement.querySelector('.tiptap') as HTMLElement;

const menu = (canvasElement: HTMLElement) =>
    canvasElement.ownerDocument.querySelector(
        '[data-slot="rich-text-editor-slash-menu"]',
    );

/** Types `/` and returns the menu's labels. */
const openSlashMenu = async (canvasElement: HTMLElement) => {
    await userEvent.click(editable(canvasElement));
    await userEvent.keyboard('/');
    const found = await waitFor(() => {
        expect(menu(canvasElement)).not.toBeNull();
        return menu(canvasElement)!;
    });
    return [...found.querySelectorAll('[role="option"]')].map(
        (o) => o.textContent,
    );
};

/**
 * Picks a `/` menu entry by typing its name: Enter once the entry picked
 * is the one typed (the menu filtered), not its first one on a slow run.
 */
const insert = async (canvasElement: HTMLElement, query: string) => {
    await openSlashMenu(canvasElement);
    await userEvent.keyboard(query);
    await waitFor(() =>
        expect(
            menu(canvasElement)?.querySelector('[aria-selected="true"]'),
        ).toHaveTextContent(new RegExp(query, 'i')),
    );
    await userEvent.keyboard('{Enter}');
};

/** A page offers every new block. */
export const OffersNewBlocks: Story = {
    play: async ({ canvasElement }) => {
        const items = await openSlashMenu(canvasElement);
        for (const label of [
            'Quote',
            'Callout',
            'Toggle',
            'To-do list',
            '2 columns',
            '3 columns',
            'Table',
            'Divider',
        ]) {
            await expect(items).toContain(label);
        }
    },
    render: (args) => <Harness {...args} />,
};

/**
 * Every profile's schema keeps to the attributes the server takes (it
 * refuses any other).
 */
export const SchemaMatchesServer: Story = {
    play: async () => {
        for (const profile of [
            'comment',
            'milestone_description',
            'page',
            'task_description',
        ] as const) {
            const schema = getSchema(
                editorExtensions({
                    getFiles: () => null,
                    getPlaceholders: () => ({ empty: '', line: '' }),
                    profile,
                }),
            );
            for (const [name, type] of Object.entries(schema.nodes)) {
                await expect({
                    node: name,
                    profile,
                    refused: refusedAttributes(
                        'node',
                        name,
                        Object.keys(type.spec.attrs ?? {}),
                    ),
                }).toEqual({ node: name, profile, refused: [] });
            }
            for (const [name, type] of Object.entries(schema.marks)) {
                await expect({
                    mark: name,
                    profile,
                    refused: refusedAttributes(
                        'mark',
                        name,
                        Object.keys(type.spec.attrs ?? {}),
                    ),
                }).toEqual({ mark: name, profile, refused: [] });
            }
        }
    },
    render: () => <div />,
};

/**
 * Descriptions take callouts, to-dos, tables and page links, not widgets
 * (pages only).
 */
export const DescriptionsHaveTables: Story = {
    args: { profile: 'task_description' },
    play: async ({ canvasElement }) => {
        const items = await openSlashMenu(canvasElement);
        await expect(items).toContain('Callout');
        await expect(items).toContain('To-do list');
        await expect(items).toContain('Table');
        await expect(items).toContain('Link to a page');
        await expect(items).not.toContain('Widget');
    },
    render: (args) => <Harness {...args} />,
};

/** A callout: info by default, its kind and emoji changed in place. */
export const Callout: Story = {
    play: async ({ args, canvasElement }) => {
        await insert(canvasElement, 'callout');
        await userEvent.keyboard('Read this first');

        const box = await waitFor(() => {
            const found = canvasElement.querySelector(
                '[data-slot="rich-text-editor-callout"]',
            ) as HTMLElement | null;
            expect(found).toHaveTextContent('Read this first');
            return found!;
        });
        await expect(box).toHaveAttribute('data-variant', 'info');
        // Its kind's emoji to start with.
        await waitFor(() => {
            expect(lastDoc(args.onChange)?.content?.[0]).toMatchObject({
                attrs: { emoji: 'ℹ️', variant: 'info' },
                type: 'callout',
            });
        });

        // Another kind: its emoji follows.
        const controls = within(box);
        const kind = controls.getByRole('combobox', { name: 'Callout kind' });
        await userEvent.selectOptions(kind, 'warning');
        await waitFor(() => {
            expect(lastDoc(args.onChange)?.content?.[0]).toMatchObject({
                attrs: { emoji: '⚠️', variant: 'warning' },
            });
        });

        // No emoji, chosen: kept when the kind changes again.
        await userEvent.selectOptions(
            controls.getByRole('combobox', { name: 'Callout emoji' }),
            '',
        );
        await userEvent.selectOptions(kind, 'tip');
        await waitFor(() => {
            expect(lastDoc(args.onChange)?.content?.[0]).toMatchObject({
                attrs: { emoji: null, variant: 'tip' },
            });
        });
    },
    render: (args) => <Harness {...args} />,
};

/** To-dos: `[ ] ` starts one, and its box checks it. */
export const TodoList: Story = {
    play: async ({ args, canvasElement }) => {
        await userEvent.click(editable(canvasElement));
        // `[[` types a `[`.
        await userEvent.keyboard('[[ ] Ship it');
        const box = await waitFor(() => {
            const found = canvasElement.querySelector(
                'ul[data-type="taskList"] input[type="checkbox"]',
            ) as HTMLInputElement | null;
            expect(found).not.toBeNull();
            return found!;
        });

        // The box sits on the line of text, centred.
        const line = box
            .closest('li')!
            .querySelector('p')!
            .getBoundingClientRect();
        const square = box.getBoundingClientRect();
        await expect(
            Math.abs(
                square.top + square.height / 2 - (line.top + line.height / 2),
            ),
        ).toBeLessThanOrEqual(2);

        await userEvent.click(box);

        await waitFor(() => {
            const list = lastDoc(args.onChange)?.content?.[0];
            expect(list?.type).toBe('taskList');
            expect(list?.content?.[0]).toMatchObject({
                attrs: { checked: true, task: null },
                type: 'taskItem',
            });
        });
    },
    render: (args) => <Harness {...args} />,
};

/** Columns: 2 side by side, each with its own text. */
export const Columns: Story = {
    play: async ({ args, canvasElement }) => {
        // A space ends the search: 2 columns comes first.
        await insert(canvasElement, 'columns');
        await userEvent.keyboard('Left');

        await waitFor(() => {
            const columns = lastDoc(args.onChange)?.content?.find(
                (n) => n.type === 'columns',
            );
            expect(columns?.content).toHaveLength(2);
            expect(columns?.content?.[0].type).toBe('column');
            expect(JSON.stringify(columns?.content?.[0])).toContain('Left');
        });
    },
    render: (args) => <Harness {...args} />,
};

/** Three columns share one row, equally. */
export const ThreeColumnsOnOneRow: Story = {
    play: async ({ canvasElement }) => {
        // The first match is 2 columns: down once for 3.
        await openSlashMenu(canvasElement);
        await userEvent.keyboard('columns');
        await waitFor(() =>
            expect(
                menu(canvasElement)?.querySelectorAll('[role="option"]'),
            ).toHaveLength(2),
        );
        await userEvent.keyboard('{ArrowDown}{Enter}');

        const columns = await waitFor(() => {
            const found = [
                ...canvasElement.querySelectorAll('.tiptap [data-column]'),
            ];
            expect(found).toHaveLength(3);
            return found.map((c) => c.getBoundingClientRect());
        });
        // Same row, same width.
        await expect(new Set(columns.map((c) => Math.round(c.top))).size).toBe(
            1,
        );
        await expect(columns[1].width).toBeCloseTo(columns[0].width, 0);
        await expect(columns[2].width).toBeCloseTo(columns[0].width, 0);
    },
    render: (args) => <Harness {...args} />,
};

/** A table: 3 by 3, with a header row. */
export const Table: Story = {
    play: async ({ args, canvasElement }) => {
        await insert(canvasElement, 'table');

        await waitFor(() => {
            const table = lastDoc(args.onChange)?.content?.find(
                (n) => n.type === 'table',
            );
            expect(table?.content).toHaveLength(3);
            expect(table?.content?.[0].content?.[0].type).toBe('tableHeader');
            expect(table?.content?.[1].content?.[0].type).toBe('tableCell');
        });
        await expect(canvasElement.querySelectorAll('.tiptap th')).toHaveLength(
            3,
        );
    },
    render: (args) => <Harness {...args} />,
};

/** A toggle: its summary, then the blocks it folds. */
export const Toggle: Story = {
    play: async ({ args, canvasElement }) => {
        await insert(canvasElement, 'toggle');

        await waitFor(() => {
            const details = lastDoc(args.onChange)?.content?.find(
                (n) => n.type === 'details',
            );
            expect(details?.content?.map((n) => n.type)).toEqual([
                'detailsSummary',
                'detailsContent',
            ]);
        });
    },
    render: (args) => <Harness {...args} />,
};

/** Highlight: a colour of the palette, from the selection toolbar. */
export const Highlight: Story = {
    play: async ({ args, canvasElement }) => {
        const area = editable(canvasElement);
        await userEvent.click(area);
        await userEvent.keyboard('Important');
        await waitFor(() => expect(area).toHaveTextContent('Important'));

        const range = document.createRange();
        range.selectNodeContents(area.firstElementChild!);
        const selection = window.getSelection()!;
        selection.removeAllRanges();
        selection.addRange(range);

        const toolbar = await waitFor(() => {
            const found = canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-selection-toolbar"]',
            ) as HTMLElement | null;
            expect(found).toBeVisible();
            return found!;
        });
        await userEvent.click(
            within(toolbar).getByRole('button', { name: 'Highlight' }),
        );
        await userEvent.click(
            within(toolbar).getByRole('button', { name: 'Green' }),
        );

        await waitFor(() => {
            expect(area.querySelector('mark')).toHaveAttribute(
                'data-color',
                'green',
            );
            expect(JSON.stringify(lastDoc(args.onChange))).toContain(
                '"color":"green"',
            );
        });
    },
    render: (args) => <Harness {...args} />,
};

/**
 * A table's toolbar, above it: lines styled, sized and coloured, a cell
 * coloured, a row added. Without lines, dashed guides show the cells, and
 * the cell being edited is marked.
 */
export const TableStyling: Story = {
    play: async ({ args, canvasElement }) => {
        await insert(canvasElement, 'table');
        const doc = canvasElement.ownerDocument;
        const toolbar = await waitFor(() => {
            const found = doc.querySelector(
                '[data-slot="rich-text-editor-table-toolbar"]',
            ) as HTMLElement | null;
            expect(found).toBeVisible();
            return found!;
        });
        // Read each time: the editor may draw the table anew.
        const table = () => canvasElement.querySelector('.tiptap table')!;
        // Above the table, never over its cells.
        await waitFor(() =>
            expect(toolbar.getBoundingClientRect().bottom).toBeLessThanOrEqual(
                table().getBoundingClientRect().top + 1,
            ),
        );
        // The cursor's cell is marked.
        await expect(
            canvasElement.querySelector('.tiptap .is-current-cell'),
        ).not.toBeNull();

        const bar = within(toolbar);
        // Only the agreed choices: no free width or colour.
        await expect(
            bar.queryByRole('combobox', { name: 'Line width' }),
        ).toBeNull();
        await expect(
            [
                ...bar
                    .getByRole('combobox', { name: 'Table lines' })
                    .querySelectorAll('option'),
            ].map((o) => o.value),
        ).toEqual(['all', 'outer', 'rows', 'none']);

        await userEvent.selectOptions(
            bar.getByRole('combobox', { name: 'Table lines' }),
            'rows',
        );
        await userEvent.click(bar.getByRole('button', { name: 'Cell colour' }));
        await userEvent.click(bar.getByRole('button', { name: 'Yellow' }));
        await userEvent.click(
            bar.getByRole('button', { name: 'Add a row below' }),
        );

        await waitFor(() => {
            const saved = lastDoc(args.onChange)?.content?.find(
                (n) => n.type === 'table',
            );
            expect(saved?.attrs).toMatchObject({ borders: 'rows' });
            expect(saved?.content).toHaveLength(4);
            expect(JSON.stringify(saved)).toContain('"background":"yellow"');
        });
        await waitFor(() => {
            expect(table()).toHaveAttribute('data-borders', 'rows');
            // Between rows only: no side lines.
            const cell = table().querySelector('td')!;
            expect(getComputedStyle(cell).borderLeftStyle).toBe('none');
            expect(getComputedStyle(cell).borderTopStyle).toBe('solid');
        });

        // All lines: the default, saved as none set.
        await userEvent.selectOptions(
            bar.getByRole('combobox', { name: 'Table lines' }),
            'all',
        );
        await waitFor(() => {
            const saved = lastDoc(args.onChange)?.content?.find(
                (n) => n.type === 'table',
            );
            expect(saved?.attrs?.borders).toBeNull();
        });

        // No lines: dashed guides while editing.
        await userEvent.selectOptions(
            bar.getByRole('combobox', { name: 'Table lines' }),
            'none',
        );
        await waitFor(() => {
            expect(table()).toHaveAttribute('data-borders', 'none');
            const cell = table().querySelector('td')!;
            expect(getComputedStyle(cell).borderTopStyle).toBe('dashed');
        });
    },
    // Room above, as on a page: the toolbar goes over the table.
    render: (args) => (
        <div className={cn('pt-32')}>
            <Harness {...args} />
        </div>
    ),
};
