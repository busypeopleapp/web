import {
    DiagramView,
    EventCardView,
    MathBlockView,
    MathInlineView,
    MessageQuoteView,
    PageLinkView,
    TableOfContentsView,
} from '@busypeople/ui/components/rich-text-editor-embed-views';

import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';

/** An attribute kept as `data-<name>` in HTML (copy and paste). */
const dataAttribute = (name: string, fallback: unknown = null) => ({
    default: fallback,
    parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`) ?? fallback,
    renderHTML: (attrs: Record<string, unknown>) =>
        attrs[name] === null || attrs[name] === undefined
            ? {}
            : { [`data-${name}`]: String(attrs[name]) },
});

/** A block drawn by a React view, edited there: no content of its own. */
const atomBlock = (
    name: string,
    attributes: Record<
        string,
        {
            default: unknown;
            parseHTML: (el: HTMLElement) => unknown;
            renderHTML: (attrs: Record<string, unknown>) => object;
        }
    >,
    view: Parameters<typeof ReactNodeViewRenderer>[0],
) =>
    Node.create({
        addAttributes: () => attributes,
        addNodeView() {
            return ReactNodeViewRenderer(view);
        },
        atom: true,
        draggable: true,
        group: 'block',
        name,
        parseHTML() {
            return [{ tag: `div[data-${name}]` }];
        },
        renderHTML({ HTMLAttributes }) {
            return [
                'div',
                mergeAttributes(HTMLAttributes, { [`data-${name}`]: '' }),
            ];
        },
    });

/** A Mermaid diagram, drawn from its source. */
export const Diagram = atomBlock(
    'diagram',
    {
        kind: dataAttribute('kind', 'mermaid'),
        source: dataAttribute('source', ''),
    },
    DiagramView,
);

/** A formula on its own line, written in LaTeX. */
export const MathBlock = atomBlock(
    'mathBlock',
    { latex: dataAttribute('latex', '') },
    MathBlockView,
);

/** The page's headings, as links, down to a level. */
export const TableOfContents = atomBlock(
    'tableOfContents',
    {
        maxLevel: {
            default: 3,
            parseHTML: (el: HTMLElement) =>
                Number(el.getAttribute('data-max-level')) || 3,
            renderHTML: (attrs: Record<string, unknown>) => ({
                'data-max-level': String(attrs.maxLevel ?? 3),
            }),
        },
    },
    TableOfContentsView,
);

/** A chat message quoted: its author, chat, text and a link to it. */
export const MessageQuote = atomBlock(
    'messageQuote',
    { chat: dataAttribute('chat'), message: dataAttribute('message') },
    MessageQuoteView,
);

/** A calendar event (or one occurrence of it): when, where, a link. */
export const EventCard = atomBlock(
    'eventCard',
    { event: dataAttribute('event'), occurrence: dataAttribute('occurrence') },
    EventCardView,
);

/** A link to a page, as a card: its name, leading to it. */
export const PageLink = atomBlock(
    'pageLink',
    { document: dataAttribute('document') },
    PageLinkView,
);

/** A formula inside a line, written in LaTeX. */
export const MathInline = Node.create({
    addAttributes: () => ({ latex: dataAttribute('latex', '') }),
    addNodeView() {
        return ReactNodeViewRenderer(MathInlineView, { as: 'span' });
    },
    atom: true,
    group: 'inline',
    inline: true,
    name: 'mathInline',
    parseHTML() {
        return [{ tag: 'span[data-math-inline]' }];
    },
    renderHTML({ HTMLAttributes }) {
        return [
            'span',
            mergeAttributes(HTMLAttributes, { 'data-math-inline': '' }),
        ];
    },
});
