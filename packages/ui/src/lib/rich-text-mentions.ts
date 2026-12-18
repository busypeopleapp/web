import { MentionView } from '@busypeople/ui/components/rich-text-editor-mention-view';

import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';

/** An attribute kept as `data-<name>` in HTML; null for none. */
const data = (name: string) => ({
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`),
    renderHTML: (attrs: Record<string, unknown>) =>
        attrs[name] ? { [`data-${name}`]: String(attrs[name]) } : {},
});

/**
 * A mention of a member, group, page, project or task, written by
 * integrations and AI apps. In the schema even though the editor doesn't
 * offer it: a node the schema doesn't know empties the whole document.
 */
export const Mention = Node.create({
    addAttributes: () => ({
        id: data('id'),
        kind: data('kind'),
    }),
    addNodeView() {
        return ReactNodeViewRenderer(MentionView, { as: 'span' });
    },
    atom: true,
    group: 'inline',
    inline: true,
    name: 'mention',
    parseHTML() {
        return [{ tag: 'span[data-mention][data-id][data-kind]' }];
    },
    renderHTML({ HTMLAttributes }) {
        return [
            'span',
            mergeAttributes(HTMLAttributes, { 'data-mention': '' }),
        ];
    },
});
