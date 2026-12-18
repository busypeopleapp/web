/**
 * References from documents to other items (members, groups, pages,
 * folders, tasks, projects), resolved by the server in batches: their names,
 * or that they're restricted or deleted.
 */

/** What a reference points to, as the resolve route names it. */
export const REFERENCE_KINDS = [
    'document',
    'folder',
    'task',
    'project',
    'member',
    'group',
    'message',
    'event',
    'file',
] as const;
export type ReferenceKind = (typeof REFERENCE_KINDS)[number];

/** A reference to an item. */
export interface IReference {
    id: string;
    kind: ReferenceKind;
    /**
     * An event's occurrence: the original start of one occurrence of a
     * repeating event, in RFC 3339 at UTC.
     */
    occurrence?: null | string;
}

/** The most references the server resolves in one call. */
const MAX_REFERENCES_PER_CALL = 100;

/**
 * The key the server answers an item under: its id, or for an event's
 * occurrence `<id>/<occurrence>`.
 */
export function answerKey(ref: IReference): string {
    return ref.kind === 'event' && ref.occurrence
        ? `${ref.id}/${ref.occurrence}`
        : ref.id;
}

/** A reference's key, to keep each one once. */
export function referenceKey(ref: IReference): string {
    return `${ref.kind}:${answerKey(ref)}`;
}

/**
 * An occurrence's start as the server keys it: RFC 3339 at UTC, to the
 * second (`2026-12-08T09:00:00Z`); null when not a date.
 */
export function utcOccurrence(value: null | string | undefined): null | string {
    if (!value) return null;
    const time = Date.parse(value);
    if (Number.isNaN(time)) return null;
    return new Date(time).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** A mention's kind, as the editor stores it, to the item's kind. */
const MENTION_KINDS: Record<string, ReferenceKind> = {
    group: 'group',
    member: 'member',
    page: 'document',
    project: 'project',
    task: 'task',
};

/** The kind of item a mention points to; null when not known here. */
export function mentionReferenceKind(kind: unknown): null | ReferenceKind {
    const name = String(kind);
    return Object.hasOwn(MENTION_KINDS, name) ? MENTION_KINDS[name] : null;
}

/** A ProseMirror node, as stored in a version's content. */
interface INode {
    attrs?: Record<string, unknown>;
    content?: INode[];
    type?: string;
}

const asId = (value: unknown): null | string =>
    typeof value === 'string' && value !== '' ? value : null;

/** The references a node holds itself (not its children's). */
function nodeReferences(node: INode): IReference[] {
    const attrs = node.attrs ?? {};
    switch (node.type) {
        case 'mention': {
            const kind = mentionReferenceKind(attrs.kind);
            const id = asId(attrs.id);
            return kind && id ? [{ id, kind }] : [];
        }
        case 'attachment':
        case 'image': {
            const id = asId(attrs['busypeople.file']);
            return id ? [{ id, kind: 'file' }] : [];
        }
        case 'eventCard': {
            const id = asId(attrs.event);
            if (!id) return [];
            const occurrence = utcOccurrence(attrs.occurrence as string);
            return [
                occurrence
                    ? { id, kind: 'event', occurrence }
                    : { id, kind: 'event' },
            ];
        }
        case 'messageQuote': {
            const id = asId(attrs.message);
            return id ? [{ id, kind: 'message' }] : [];
        }
        case 'pageLink': {
            const id = asId(attrs.document);
            return id ? [{ id, kind: 'document' }] : [];
        }
        case 'taskItem': {
            const id = asId(attrs.task);
            return id ? [{ id, kind: 'task' }] : [];
        }
        case 'widget': {
            const id = asId(attrs.target);
            const kind = String(attrs.kind);
            if (!id) return [];
            if (kind.startsWith('project.')) return [{ id, kind: 'project' }];
            if (kind.startsWith('task.')) return [{ id, kind: 'task' }];
            return [];
        }
        default:
            return [];
    }
}

/**
 * Every reference a document holds (mentions, page links, linked to-dos,
 * widgets, quoted messages, event cards, files), each once, in document
 * order.
 */
export function collectReferences(doc: unknown): IReference[] {
    const found = new Map<string, IReference>();
    const walk = (node: INode) => {
        for (const ref of nodeReferences(node)) {
            const key = referenceKey(ref);
            if (!found.has(key)) found.set(key, ref);
        }
        node.content?.forEach(walk);
    };
    if (doc && typeof doc === 'object') walk(doc as INode);
    return [...found.values()];
}

/** References split into calls the server takes. */
export function referenceChunks(
    refs: IReference[],
    size = MAX_REFERENCES_PER_CALL,
): IReference[][] {
    const chunks: IReference[][] = [];
    for (let i = 0; i < refs.length; i += size) {
        chunks.push(refs.slice(i, i + size));
    }
    return chunks;
}

/** What the server said of an item, whatever its kind. */
export interface IResolvedFlags {
    deleted?: boolean;
    removed?: boolean;
    restricted?: boolean;
    trashed?: boolean;
}

/**
 * How to show a resolved item: hidden from the user (`restricted`), gone
 * (`deleted`), a removed member (`removed`), in the trash (`trashed`), or
 * as itself (`ok`).
 */
export type ReferenceState =
    'deleted' | 'ok' | 'removed' | 'restricted' | 'trashed';

/** How to show an item from what the server said of it. */
export function referenceState(value: IResolvedFlags): ReferenceState {
    if (value.deleted) return 'deleted';
    if (value.restricted) return 'restricted';
    if (value.removed) return 'removed';
    if (value.trashed) return 'trashed';
    return 'ok';
}
