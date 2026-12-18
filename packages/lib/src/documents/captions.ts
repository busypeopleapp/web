import * as z from 'zod';

/**
 * Blocks that take an optional title (shown above) and description (a
 * caption below, line breaks kept). The server refuses them on any other
 * block, and longer than its limits.
 */
export const CAPTIONED_NODES = [
    'codeBlock',
    'diagram',
    'mathBlock',
    'table',
    'widget',
] as const;
export type CaptionedNode = (typeof CAPTIONED_NODES)[number];

/** The longest title and description the server takes. */
export const TITLE_MAX = 500;
export const DESCRIPTION_MAX = 2000;

/** Whether a block takes a title and a description. */
export function isCaptioned(type: string): type is CaptionedNode {
    return (CAPTIONED_NODES as readonly string[]).includes(type);
}

/** A block's title and description, as the caption dialog edits them. */
export const captionSchema = z.object({
    description: z.string().max(DESCRIPTION_MAX),
    title: z.string().max(TITLE_MAX),
});
export type CaptionValues = z.infer<typeof captionSchema>;

/** The dialog's values from a block's attributes (none: empty). */
export function captionValues(attrs: Record<string, unknown>): CaptionValues {
    const text = (v: unknown) => (typeof v === 'string' ? v : '');
    return { description: text(attrs.description), title: text(attrs.title) };
}

/**
 * The attributes to set from the dialog's values: trimmed, null when
 * blank (none), the description's line breaks kept.
 */
export function captionAttributes(values: CaptionValues): {
    description: null | string;
    title: null | string;
} {
    const title = values.title.trim();
    const description = values.description.replace(/^\s+|\s+$/g, '');
    return { description: description || null, title: title || null };
}
