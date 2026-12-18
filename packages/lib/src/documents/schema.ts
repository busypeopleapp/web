/**
 * The attributes the server takes on each node and mark of a document,
 * besides `busypeople.id` (taken on any node). Anything else is refused
 * with 422 InvalidDocumentContent: the editor's schema keeps to these.
 */

/** Attributes allowed by node type. */
const NODE_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
    attachment: ['busypeople.file', 'display', 'name', 'mimeType', 'size'],
    blockquote: [],
    bulletList: [],
    callout: ['variant', 'emoji'],
    codeBlock: ['language', 'title', 'description'],
    column: ['width'],
    columns: [],
    customEmoji: ['shortcode'],
    dateMention: ['date', 'time', 'zone', 'remind'],
    details: ['open'],
    detailsContent: [],
    detailsSummary: [],
    diagram: ['kind', 'source', 'title', 'description'],
    doc: [],
    eventCard: ['event', 'occurrence'],
    hardBreak: [],
    heading: ['level'],
    horizontalRule: [],
    image: [
        'busypeople.file',
        'alt',
        'title',
        'displayWidth',
        'width',
        'height',
    ],
    listItem: [],
    mathBlock: ['latex', 'title', 'description'],
    mathInline: ['latex'],
    mention: ['kind', 'id'],
    messageQuote: ['chat', 'message'],
    orderedList: ['start', 'type'],
    pageLink: ['document'],
    paragraph: [],
    table: ['borders', 'title', 'description'],
    tableCell: ['colspan', 'rowspan', 'colwidth', 'align', 'background'],
    tableHeader: ['colspan', 'rowspan', 'colwidth', 'align', 'background'],
    tableOfContents: ['maxLevel'],
    tableRow: [],
    taskItem: ['checked', 'task'],
    taskList: [],
    text: [],
    widget: ['kind', 'target', 'config', 'title', 'description'],
};

/** Attributes allowed by mark type. */
const MARK_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
    bold: [],
    code: [],
    comment: ['thread'],
    highlight: ['color'],
    italic: [],
    link: ['href', 'target', 'rel', 'class', 'title'],
    strike: [],
    underline: [],
};

/** The block id, taken on any node. */
const BLOCK_ID = 'busypeople.id';

/**
 * The attributes of a node or mark type the server would refuse; every
 * attribute when it doesn't know the type at all.
 */
export function refusedAttributes(
    kind: 'mark' | 'node',
    type: string,
    attributes: Iterable<string>,
): string[] {
    const allowed = (kind === 'node' ? NODE_ATTRIBUTES : MARK_ATTRIBUTES)[type];
    return [...attributes].filter(
        (name) =>
            !allowed ||
            (!allowed.includes(name) &&
                !(kind === 'node' && name === BLOCK_ID)),
    );
}
