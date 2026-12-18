import {
    CalloutView,
    TaskItemView,
} from '@busypeople/ui/components/rich-text-editor-block-views';
import {
    CALLOUT_EMOJI,
    CALLOUT_VARIANTS,
    type CalloutVariant,
} from '@busypeople/ui/lib/rich-text-callout';
import type { ITodoTaskDefaults } from '@busypeople/ui/lib/rich-text-task';

import { mergeAttributes, Node } from '@tiptap/core';
import { Highlight } from '@tiptap/extension-highlight';
import { TaskItem } from '@tiptap/extension-list';
import { TextSelection } from '@tiptap/pm/state';
import { ReactNodeViewRenderer } from '@tiptap/react';

/** The highlight colours: a fixed palette, drawn for both themes. */
export const HIGHLIGHT_COLORS = [
    'yellow',
    'green',
    'blue',
    'pink',
    'purple',
    'red',
    'orange',
    'gray',
] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];

declare module '@tiptap/core' {
    // Tiptap's own name: its commands are typed by augmenting it.
    // eslint-disable-next-line @typescript-eslint/naming-convention
    interface Commands<ReturnType> {
        callout: {
            /** Wraps the selected blocks in a callout. */
            setCallout: (attrs?: {
                emoji?: null | string;
                variant?: CalloutVariant;
            }) => ReturnType;
        };
        columns: {
            /** Inserts 2 to 4 empty columns. */
            insertColumns: (count: number) => ReturnType;
        };
    }
}

/**
 * Highlighted text, in a colour of the palette (`color`, yellow by
 * default): no free colour, so it reads in dark mode too.
 */
export const PaletteHighlight = Highlight.extend({
    addAttributes() {
        return {
            color: {
                default: 'yellow',
                parseHTML: (el) => {
                    const color = el.getAttribute('data-color');
                    return HIGHLIGHT_COLORS.includes(color as HighlightColor)
                        ? color
                        : 'yellow';
                },
                renderHTML: (attrs) => ({ 'data-color': attrs.color }),
            },
        };
    },
}).configure({ multicolor: true });

/**
 * A to-do item, which may be linked to a project task (`task`, its id):
 * its checkbox then follows the task. Items nest.
 */
export const LinkedTaskItem = TaskItem.extend<
    ReturnType<NonNullable<typeof TaskItem.config.addOptions>> & {
        /** Where a task made from a to-do goes; null: picked. */
        getTaskDefaults: () => false | ITodoTaskDefaults | null;
        /** A task was made from a to-do (its id). */
        onTaskCreated: (taskId: string) => void;
    }
>({
    addAttributes() {
        return {
            ...this.parent?.(),
            task: {
                default: null,
                parseHTML: (el) => el.getAttribute('data-task'),
                renderHTML: (attrs) =>
                    attrs.task ? { 'data-task': attrs.task } : {},
            },
        };
    },
    addNodeView() {
        // The item itself is the list's `li`.
        return ReactNodeViewRenderer(TaskItemView, { as: 'li' });
    },
    addOptions() {
        return {
            ...this.parent!(),
            getTaskDefaults: () => null,
            onTaskCreated: () => undefined,
        };
    },
}).configure({ nested: true });

/**
 * A callout: blocks set apart in a coloured box, with an optional emoji
 * (`variant`: info, tip, warning, danger, success or neutral).
 */
export const Callout = Node.create({
    addAttributes() {
        return {
            emoji: {
                default: null,
                parseHTML: (el) => el.getAttribute('data-emoji') || null,
                renderHTML: (attrs) =>
                    attrs.emoji ? { 'data-emoji': attrs.emoji } : {},
            },
            variant: {
                default: 'info',
                parseHTML: (el) => {
                    const v = el.getAttribute('data-variant');
                    return CALLOUT_VARIANTS.includes(v as CalloutVariant)
                        ? v
                        : 'info';
                },
                renderHTML: (attrs) => ({ 'data-variant': attrs.variant }),
            },
        };
    },
    addCommands() {
        return {
            setCallout:
                (attrs) =>
                ({ commands }) => {
                    // The kind's emoji unless one (or none) is given.
                    const variant = attrs?.variant ?? 'info';
                    const emoji =
                        attrs?.emoji === undefined
                            ? CALLOUT_EMOJI[variant]
                            : attrs.emoji;
                    return commands.wrapIn(this.name, { emoji, variant });
                },
        };
    },
    addNodeView() {
        return ReactNodeViewRenderer(CalloutView);
    },
    content: 'block+',
    defining: true,
    group: 'block',
    name: 'callout',
    parseHTML() {
        return [{ tag: 'div[data-callout]' }];
    },
    renderHTML({ HTMLAttributes }) {
        return [
            'div',
            mergeAttributes(HTMLAttributes, { 'data-callout': '' }),
            0,
        ];
    },
});

/**
 * One column of a `columns` block (`width`: its share of the row, between
 * 0 and 1; null for an equal share).
 */
export const Column = Node.create({
    addAttributes() {
        return {
            width: {
                default: null,
                parseHTML: (el) => {
                    const w = Number(el.getAttribute('data-width'));
                    return w > 0 && w < 1 ? w : null;
                },
                renderHTML: (attrs) =>
                    attrs.width ? { 'data-width': String(attrs.width) } : {},
            },
        };
    },
    content: 'block+',
    defining: true,
    isolating: true,
    name: 'column',
    parseHTML() {
        return [{ tag: 'div[data-column]' }];
    },
    renderHTML({ HTMLAttributes }) {
        return [
            'div',
            mergeAttributes(HTMLAttributes, { 'data-column': '' }),
            0,
        ];
    },
});

/** Blocks side by side, in 2 to 4 columns. */
export const Columns = Node.create({
    addCommands() {
        return {
            insertColumns:
                (count) =>
                ({ chain, state }) => {
                    const n = Math.min(4, Math.max(2, Math.round(count)));
                    const from = state.selection.from;
                    return chain()
                        .insertContent({
                            content: Array.from({ length: n }, () => ({
                                content: [{ type: 'paragraph' }],
                                type: 'column',
                            })),
                            type: 'columns',
                        })
                        .command(({ tr }) => {
                            // The cursor goes in the first column.
                            let first: null | number = null;
                            tr.doc.nodesBetween(
                                Math.max(0, from - 1),
                                tr.doc.content.size,
                                (node, pos) => {
                                    if (first !== null) return false;
                                    if (node.type.name === 'column') {
                                        first = pos + 2;
                                        return false;
                                    }
                                    return true;
                                },
                            );
                            if (first !== null) {
                                tr.setSelection(
                                    TextSelection.create(tr.doc, first),
                                );
                            }
                            return true;
                        })
                        .run();
                },
        };
    },
    content: 'column{2,4}',
    defining: true,
    group: 'block',
    isolating: true,
    name: 'columns',
    parseHTML() {
        return [{ tag: 'div[data-columns]' }];
    },
    renderHTML({ HTMLAttributes, node }) {
        // One track per column, at its share of the row (1/n when unset).
        const tracks: string[] = [];
        node.forEach((column) => {
            const width = column.attrs.width as null | number;
            tracks.push(`minmax(0, ${width ?? 1 / node.childCount}fr)`);
        });
        return [
            'div',
            mergeAttributes(HTMLAttributes, {
                'data-columns': '',
                style: `grid-template-columns: ${tracks.join(' ')}`,
            }),
            0,
        ];
    },
});
