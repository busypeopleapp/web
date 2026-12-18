import {
    HIGHLIGHT_COLORS,
    type HighlightColor,
} from '@busypeople/ui/lib/rich-text-blocks';

import { Extension } from '@tiptap/core';
import {
    Table,
    TableCell,
    TableHeader,
    TableView,
} from '@tiptap/extension-table';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

/**
 * Which lines a table draws, in the theme's colour: every cell's (`all`,
 * the default), its outline (`outer`), between rows (`rows`), or none
 * (guides while editing).
 */
export const TABLE_BORDERS = ['all', 'outer', 'rows', 'none'] as const;
export type TableBorders = (typeof TABLE_BORDERS)[number];

const isColor = (value: unknown): value is HighlightColor =>
    HIGHLIGHT_COLORS.includes(value as HighlightColor);

/** The resizable table's view, which also says which lines it draws. */
class StyledTableView extends TableView {
    constructor(...args: ConstructorParameters<typeof TableView>) {
        super(...args);
        this.applyStyle(args[0]);
    }

    override update(node: PMNode): boolean {
        const updated = super.update(node);
        if (updated) this.applyStyle(node);
        return updated;
    }

    private applyStyle(node: PMNode) {
        const borders = node.attrs.borders as null | TableBorders;
        if (borders && borders !== 'all') this.table.dataset.borders = borders;
        else delete this.table.dataset.borders;
    }
}

/**
 * A table whose lines are chosen (`borders`: all, outer, rows or none;
 * null for all), drawn in the theme's colour.
 */
export const StyledTable = Table.extend({
    addAttributes() {
        return {
            ...this.parent?.(),
            borders: {
                default: null,
                parseHTML: (el) => {
                    const v = el.getAttribute('data-borders');
                    return TABLE_BORDERS.includes(v as TableBorders) &&
                        v !== 'all'
                        ? v
                        : null;
                },
                renderHTML: (attrs) =>
                    attrs.borders ? { 'data-borders': attrs.borders } : {},
            },
        };
    },
}).configure({ resizable: true, View: StyledTableView });

/** A cell's background: a palette colour, or null. */
const background = {
    default: null,
    parseHTML: (el: HTMLElement) => {
        const v = el.getAttribute('data-background');
        return isColor(v) ? v : null;
    },
    renderHTML: (attrs: Record<string, unknown>) =>
        attrs.background ? { 'data-background': attrs.background } : {},
};

/** A table cell with an optional background colour. */
export const ColoredTableCell = TableCell.extend({
    addAttributes() {
        return { ...this.parent?.(), background };
    },
});

/** A header cell with an optional background colour. */
export const ColoredTableHeader = TableHeader.extend({
    addAttributes() {
        return { ...this.parent?.(), background };
    },
});

const CURRENT_CELL_KEY = new PluginKey('currentCell');

/**
 * Marks the cell the cursor is in (`is-current-cell`), while editing: the
 * way to see where one is in a table without lines.
 */
export const CurrentTableCell = Extension.create({
    addProseMirrorPlugins() {
        const editor = this.editor;
        return [
            new Plugin({
                key: CURRENT_CELL_KEY,
                props: {
                    decorations: (state) => {
                        if (!editor.isEditable) return null;
                        const { $from } = state.selection;
                        for (let depth = $from.depth; depth > 0; depth--) {
                            const node = $from.node(depth);
                            const name = node.type.name;
                            if (
                                name === 'tableCell' ||
                                name === 'tableHeader'
                            ) {
                                const pos = $from.before(depth);
                                return DecorationSet.create(state.doc, [
                                    Decoration.node(pos, pos + node.nodeSize, {
                                        class: 'is-current-cell',
                                    }),
                                ]);
                            }
                        }
                        return null;
                    },
                },
            }),
        ];
    },
    name: 'currentTableCell',
});
