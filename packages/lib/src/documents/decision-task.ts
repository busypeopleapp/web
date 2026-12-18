/** The task made from changes asked for on a page. */

const lines = (note: null | string) =>
    (note ?? '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

/** Its name to start from: the note's first line, as long as one can be. */
export function decisionTaskName(note: null | string): string {
    return (lines(note)[0] ?? '').replace(/\s+/g, ' ').slice(0, 256);
}

/**
 * Its description: who asked (`intro`, a sentence), the page, and the whole
 * note as a quote.
 */
export function decisionTaskDescription({
    document,
    intro,
    note,
}: {
    /** The page's id. */
    document: string;
    intro: string;
    note: null | string;
}) {
    const paragraph = (text: string) => ({
        content: [{ text, type: 'text' }],
        type: 'paragraph',
    });
    const quoted = lines(note).map(paragraph);
    return {
        content: [
            paragraph(intro),
            { attrs: { document }, type: 'pageLink' },
            ...(quoted.length > 0
                ? [{ content: quoted, type: 'blockquote' }]
                : []),
        ],
        type: 'doc',
    };
}
