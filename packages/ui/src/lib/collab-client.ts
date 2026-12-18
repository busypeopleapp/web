/**
 * Who this tab is, to co-editing: one id per document, shared by what
 * joins it (the editor, the page's avatars), so the server tells this tab
 * apart from the user's others.
 */
const clients = new Map<string, string>();

/** This tab's client id for a document. */
export function documentClientId(documentId: string): string {
    let id = clients.get(documentId);
    if (!id) {
        id = crypto.randomUUID();
        clients.set(documentId, id);
    }
    return id;
}

/** The colours of other people's cursors. */
const CURSOR_COLORS = [
    '#e11d48',
    '#2563eb',
    '#16a34a',
    '#d97706',
    '#7c3aed',
    '#0891b2',
    '#db2777',
    '#65a30d',
] as const;

/** A person's cursor colour: always the same for them. */
export function cursorColor(userId: string): string {
    let hash = 0;
    for (const char of userId) hash = (hash * 31 + char.charCodeAt(0)) | 0;
    return CURSOR_COLORS[Math.abs(hash) % CURSOR_COLORS.length];
}
