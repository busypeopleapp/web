/** A node of a comment's body. */
interface INode {
    content?: INode[];
    text?: string;
    type?: string;
}

/** Nodes that are something even without text. */
const SOLID = new Set(['customEmoji', 'dateMention', 'image', 'mention']);

/**
 * Whether a comment's body says nothing: no text but spaces, no image,
 * mention, date nor custom emoji. Such a comment isn't sent.
 */
export function isEmptyComment(doc: unknown): boolean {
    const visit = (node: INode | null | undefined): boolean => {
        if (!node) return true;
        if (node.type && SOLID.has(node.type)) return false;
        if (node.text && node.text.trim()) return false;
        return (node.content ?? []).every(visit);
    };
    return visit(doc as INode | null);
}
