import { WidgetView } from '@busypeople/ui/components/rich-text-editor-widget-views';

import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';

/**
 * A widget: a block showing a project's or a task's data (a card, a
 * progress, counts, a task list), read with the reader's rights.
 */
export const Widget = Node.create({
    addAttributes() {
        return {
            config: {
                default: {},
                parseHTML: (el) => {
                    try {
                        return JSON.parse(
                            el.getAttribute('data-config') ?? '{}',
                        );
                    } catch {
                        return {};
                    }
                },
                renderHTML: (attrs) => ({
                    'data-config': JSON.stringify(attrs.config ?? {}),
                }),
            },
            kind: {
                default: 'project.card',
                parseHTML: (el) => el.getAttribute('data-kind'),
                renderHTML: (attrs) => ({ 'data-kind': attrs.kind }),
            },
            target: {
                default: null,
                parseHTML: (el) => el.getAttribute('data-target'),
                renderHTML: (attrs) =>
                    attrs.target ? { 'data-target': attrs.target } : {},
            },
        };
    },
    addNodeView() {
        return ReactNodeViewRenderer(WidgetView);
    },
    atom: true,
    draggable: true,
    group: 'block',
    name: 'widget',
    parseHTML() {
        return [{ tag: 'div[data-widget]' }];
    },
    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { 'data-widget': '' })];
    },
});
