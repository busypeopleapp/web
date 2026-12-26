/**
 * Access to folders and pages: each caller gets one level on each, and each
 * level includes the ones before it.
 */
export const ACCESS_LEVELS = ['view', 'comment', 'edit', 'manage'] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

/** Who an access entry is given to. */
export const ACCESS_PRINCIPALS = [
    'user',
    'group',
    'project_members',
    'project_admins',
    'chat_participants',
    'workspace_members',
    'workspace_admins',
] as const;
export type AccessPrincipal = (typeof ACCESS_PRINCIPALS)[number];

/** An access entry, as read from the server. */
export interface IAccessEntry {
    /** For an inherited entry: the folder it is set on. */
    folder?: null | string;
    id: string;
    level: string;
    principal: string;
    principal_id?: null | string;
    /** `direct` (set by users), `system` or `project_link`. */
    source: string;
}

/** An access entry, as sent back to the server. */
export interface IAccessEntryInput {
    level: AccessLevel;
    principal: AccessPrincipal;
    principal_id?: null | string;
}

/** The most entries a folder or page may have, as the server checks it. */
export const MAX_ACCESS_ENTRIES = 100;

/** Whether `level` gives at least `min` (an unknown level gives nothing). */
export function hasAccess(level: null | string | undefined, min: AccessLevel) {
    const index = ACCESS_LEVELS.indexOf(level as AccessLevel);
    return index >= 0 && index >= ACCESS_LEVELS.indexOf(min);
}

/** Whether entries given to this principal name someone (an id). */
export function principalNeedsId(principal: string): boolean {
    return (
        principal !== 'workspace_members' && principal !== 'workspace_admins'
    );
}

/** The key that tells two entries for the same principal apart. */
export function principalKey(entry: {
    principal: string;
    principal_id?: null | string;
}): string {
    return `${entry.principal}:${entry.principal_id ?? ''}`;
}

/** Whether users may change or remove this entry: set by them. */
export function isEditableEntry(entry: IAccessEntry): boolean {
    return entry.source === 'direct';
}

/**
 * The entries to send back: the ones users set, the others being kept by
 * the server whatever is sent.
 */
export function toAccessInput(entries: IAccessEntry[]): IAccessEntryInput[] {
    return entries.filter(isEditableEntry).map((entry) => ({
        level: entry.level as AccessLevel,
        principal: entry.principal as AccessPrincipal,
        ...(principalNeedsId(entry.principal)
            ? { principal_id: entry.principal_id ?? null }
            : {}),
    }));
}

/**
 * A folder that holds nothing but the folders the server keeps in it: the
 * projects' and the integrations' roots. Nothing is added to it.
 */
export function holdsSystemFolders(folder: { system?: null | string }) {
    return folder.system === 'projects' || folder.system === 'integrations';
}
