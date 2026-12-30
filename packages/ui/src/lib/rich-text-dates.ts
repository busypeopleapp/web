import { DateMentionView } from '@busypeople/ui/components/rich-text-editor-date-view';

import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';

/** An attribute kept as `data-<name>` in HTML; null for none. */
const data = (name: string, read: (v: string) => unknown = (v) => v) => ({
    default: null,
    parseHTML: (el: HTMLElement) => {
        const v = el.getAttribute(`data-${name}`);
        return v === null ? null : read(v);
    },
    renderHTML: (attrs: Record<string, unknown>) =>
        attrs[name] === null || attrs[name] === undefined
            ? {}
            : { [`data-${name}`]: String(attrs[name]) },
});

/**
 * A date in the text: a day, maybe a time in a zone, and whether its
 * author is reminded of it.
 */
export const DateMention = Node.create({
    addAttributes: () => ({
        date: data('date'),
        remind: data('remind', (v) => (v === 'true' ? true : null)),
        time: data('time'),
        zone: data('zone'),
    }),
    addNodeView() {
        return ReactNodeViewRenderer(DateMentionView, {
            as: 'span',
            // For the links to a date (see `dateSelector`).
            attrs: ({ node }) => {
                const { date, remind, time } = node.attrs as Record<
                    string,
                    unknown
                >;
                return {
                    ...(date ? { 'data-mention-date': String(date) } : {}),
                    ...(time ? { 'data-mention-time': String(time) } : {}),
                    ...(remind === true ? { 'data-mention-remind': '' } : {}),
                };
            },
        });
    },
    atom: true,
    group: 'inline',
    inline: true,
    name: 'dateMention',
    parseHTML() {
        return [{ tag: 'span[data-date-mention]' }];
    },
    renderHTML({ HTMLAttributes }) {
        return [
            'span',
            mergeAttributes(HTMLAttributes, { 'data-date-mention': '' }),
        ];
    },
});
