import type { IWorkspaceSetting } from '@busypeople/lib/chats/settings';

/**
 * The document switches and limits of a workspace the client follows
 * (most gated by its plan: off, the server answers 403 PlanLimit).
 */
export interface IDocumentSettings {
    /** Pages approved or sent back for changes. */
    approvals: boolean;
    /** Pages co-edited; off, one editor at a time, saved whole. */
    coediting: boolean;
    /** New comment threads and replies (those there stay readable). */
    comments: boolean;
    /** The largest export, in MiB (403 PlanQuota beyond). */
    exportMaxMB: number;
    /** Pages exported as files. */
    exports: boolean;
    /** Pages imported from Markdown or HTML. */
    imports: boolean;
    /** Pages used as templates, and new pages made from them. */
    templates: boolean;
    /** Days a trashed page or folder stays before it's deleted for good. */
    trashRetentionDays: number;
    /** Versions kept of each document (older ones pruned). */
    versionsKept: number;
}

/** On until read, as on the server by default. */
export const DEFAULT_DOCUMENT_SETTINGS: Readonly<IDocumentSettings> = {
    approvals: true,
    coediting: true,
    comments: true,
    exportMaxMB: 50,
    exports: true,
    imports: true,
    templates: true,
    trashRetentionDays: 30,
    versionsKept: 1000,
};

/** Reads the document settings from a workspace's settings. */
export function parseDocumentSettings(
    list: IWorkspaceSetting[],
): IDocumentSettings {
    const value = (key: string) =>
        list.find((s) => s.key === `documents.${key}`)?.value.trim();
    const on = (key: string, fallback: boolean) => {
        const v = value(key);
        return v === undefined ? fallback : v === 'true';
    };
    /** A whole number, at least `min`; the default else. */
    const count = (key: string, min: number, fallback: number) => {
        const n = Number.parseInt(value(key) ?? '', 10);
        return Number.isFinite(n) && n >= min ? n : fallback;
    };
    const d = DEFAULT_DOCUMENT_SETTINGS;
    return {
        approvals: on('approvals', d.approvals),
        coediting: on('coediting', d.coediting),
        comments: on('comments', d.comments),
        exportMaxMB: count('export_max_mb', 1, d.exportMaxMB),
        exports: on('exports', d.exports),
        imports: on('imports', d.imports),
        templates: on('templates', d.templates),
        trashRetentionDays: count(
            'trash_retention_days',
            1,
            d.trashRetentionDays,
        ),
        versionsKept: count('versions_kept', 1, d.versionsKept),
    };
}
