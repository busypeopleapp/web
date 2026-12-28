/**
 * Live changes to folders and pages (`document.event` frames): what to read
 * again. Frames carry ids only, for every member whatever their access, so
 * the client reads the changes back through REST.
 */

/** What a frame asks the client to read again. */
export interface IDocumentEventTargets {
    /** Folders or pages changed: to read again where shown. */
    items: string[];
    /** The workspace's page labels changed: they read again. */
    labels: boolean;
    /** Tree levels whose content changed; null: the root. */
    levels: (null | string)[];
    /** What's shared with the user may differ: "Shared with me" reads again. */
    shared: boolean;
    /** Access changed: everything under the item may differ. */
    wide: boolean;
}

/** Changes that may change what's shared with the user. */
const SHARED_TYPES = new Set([
    'access.changed',
    'document.created',
    'document.moved',
    'folder.created',
    'folder.moved',
    'links.changed',
    'owners.changed',
]);

/** A `document.event` frame's payload. */
interface IDocumentEvent {
    data?: {
        document?: string;
        folder?: string;
        folders?: string[];
        root?: boolean;
    };
    type?: string;
}

/** What to read again after a documents change. */
export function documentEventTargets(event: unknown): IDocumentEventTargets {
    const { data = {}, type = '' } = (event ?? {}) as IDocumentEvent;
    // Its text only, every few seconds: the page open reads it by itself.
    if (type === 'live.saved') {
        return {
            items: [],
            labels: false,
            levels: [],
            shared: false,
            wide: false,
        };
    }
    const items = [data.folder, data.document].filter(
        (id): id is string => typeof id === 'string' && id !== '',
    );
    const levels: (null | string)[] = [...(data.folders ?? [])];
    if (data.root) levels.push(null);
    return {
        items,
        labels: type === 'labels.changed',
        levels,
        shared: SHARED_TYPES.has(type),
        wide:
            type === 'access.changed' ||
            type === 'folder.trashed' ||
            type === 'folder.restored',
    };
}

/** A tree level's key: a folder's id, or the root's. */
export function levelKey(folder: null | string): string {
    return folder ?? 'root';
}
