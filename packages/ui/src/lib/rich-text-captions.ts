import { CAPTIONED_NODES } from '@busypeople/lib/documents/captions';
import { cn } from '@busypeople/ui/lib/utils';

import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

const CAPTIONS_KEY = new PluginKey('blockCaptions');

/** A text attribute kept as `data-<name>` in HTML; null for none. */
const textAttribute = (name: string) => ({
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`) || null,
    renderHTML: (attrs: Record<string, unknown>) =>
        typeof attrs[name] === 'string' && attrs[name]
            ? { [`data-${name}`]: attrs[name] as string }
            : {},
});

/** The title over a block, or its description under it. */
function captionElement(kind: 'description' | 'title', text: string) {
    const el = document.createElement('div');
    el.contentEditable = 'false';
    el.dataset.slot =
        kind === 'title'
            ? 'rich-text-editor-block-title'
            : 'rich-text-editor-block-caption';
    el.className =
        kind === 'title'
            ? cn('font-semibold', 'mb-1', 'mt-3', 'text-sm')
            : cn(
                  'mb-3',
                  'mt-1',
                  'text-muted-foreground',
                  'text-sm',
                  'whitespace-pre-line',
              );
    el.textContent = text;
    return el;
}

/**
 * The title (above) and description (a caption under) of code blocks, math
 * blocks, tables, diagrams and widgets: their attributes, and drawn around
 * each block that has them, outside its content (not edited as text).
 */
export const BlockCaptions = Extension.create<{ types: string[] }>({
    addGlobalAttributes() {
        return [
            {
                attributes: {
                    description: textAttribute('description'),
                    title: textAttribute('title'),
                },
                types: this.options.types,
            },
        ];
    },
    addOptions() {
        return { types: [...CAPTIONED_NODES] };
    },
    addProseMirrorPlugins() {
        const types = new Set(this.options.types);
        const decorate = (doc: ProseMirrorNode) => {
            const decorations: Decoration[] = [];
            doc.descendants((node, pos) => {
                if (!types.has(node.type.name)) return true;
                const title = node.attrs.title as null | string;
                const description = node.attrs.description as null | string;
                if (title) {
                    decorations.push(
                        Decoration.widget(
                            pos,
                            () => captionElement('title', title),
                            { key: `title:${pos}:${title}`, side: -1 },
                        ),
                    );
                }
                if (description) {
                    decorations.push(
                        Decoration.widget(
                            pos + node.nodeSize,
                            () => captionElement('description', description),
                            {
                                key: `description:${pos}:${description}`,
                                side: 1,
                            },
                        ),
                    );
                }
                // Their content holds no captioned block.
                return false;
            });
            return DecorationSet.create(doc, decorations);
        };
        return [
            new Plugin({
                key: CAPTIONS_KEY,
                props: {
                    decorations: (state) => decorate(state.doc),
                },
            }),
        ];
    },
    name: 'blockCaptions',
});
