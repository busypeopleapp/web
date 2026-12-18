/**
 * What a document is for, which decides what its content may hold. The
 * server refuses anything else, so the editor's schema is built from it.
 */
export type EditorProfile =
    'comment' | 'milestone_description' | 'page' | 'task_description';

/** Allowed in every profile, comment bodies included. */
const BASIC_NODES = [
    'doc',
    'text',
    'paragraph',
    'hardBreak',
    'bulletList',
    'orderedList',
    'listItem',
    'blockquote',
    'image',
    'mention',
    'dateMention',
    'customEmoji',
] as const;

/** Allowed in comment bodies too, besides the basic nodes. */
const COMMENT_NODES = ['codeBlock'] as const;

/** Allowed in descriptions and pages, not in comment bodies. */
const RICH_NODES = [
    'heading',
    'codeBlock',
    'horizontalRule',
    'attachment',
    'callout',
    'details',
    'detailsSummary',
    'detailsContent',
    'columns',
    'column',
    'taskList',
    'taskItem',
    'tableOfContents',
    'mathBlock',
    'mathInline',
    'diagram',
    'messageQuote',
    'eventCard',
    'table',
    'tableRow',
    'tableHeader',
    'tableCell',
    'pageLink',
] as const;

/** Allowed in pages only. */
const PAGE_NODES = ['widget'] as const;

const BASIC_MARKS = [
    'bold',
    'italic',
    'strike',
    'underline',
    'code',
    'highlight',
    'link',
] as const;

const DESCRIPTION_NODES = new Set<string>([...BASIC_NODES, ...RICH_NODES]);

const PROFILE_NODES: Record<EditorProfile, ReadonlySet<string>> = {
    comment: new Set([...BASIC_NODES, ...COMMENT_NODES]),
    milestone_description: DESCRIPTION_NODES,
    page: new Set([...BASIC_NODES, ...RICH_NODES, ...PAGE_NODES]),
    task_description: DESCRIPTION_NODES,
};

const PROFILE_MARKS: Record<EditorProfile, ReadonlySet<string>> = {
    comment: new Set(BASIC_MARKS),
    milestone_description: new Set(BASIC_MARKS),
    // Comment threads anchor on text of pages only.
    page: new Set([...BASIC_MARKS, 'comment']),
    task_description: new Set(BASIC_MARKS),
};

/** Whether a node type may appear in a document of this profile. */
export function profileAllowsNode(
    profile: EditorProfile,
    node: string,
): boolean {
    return PROFILE_NODES[profile].has(node);
}

/** Whether a mark type may appear in a document of this profile. */
export function profileAllowsMark(
    profile: EditorProfile,
    mark: string,
): boolean {
    return PROFILE_MARKS[profile].has(mark);
}
