import { storageKey } from '@busypeople/lib/storage/Storage';

/**
 * The device's preferences, the same for every workspace of the page when
 * its storage is scoped (see `StorageProvider`): the theme, the language,
 * the header, the editor's toolbar, the voice messages' speed, the status
 * editors, the palette's tips (and the sidebars', below). Any other key is
 * the workspace's.
 */
const DEVICE_KEYS: ReadonlySet<string> = new Set(
    [
        'chats.voiceSpeed',
        'editor.toolbar',
        'locale',
        'palette.tip',
        'palette.used',
        'status-graph.snap-to-grid',
        'ui-header',
        'ui-theme',
        'use-visual-status-editor',
    ].map((key) => storageKey(key)),
);

/** The sidebars' keys (`sidebar-<breakpoint>`), as stored. */
const SIDEBARS = `${storageKey('sidebar')}-`;

/**
 * Whether a key, as the storer gets it (see `storageKey`), is one of the
 * device's preferences, kept the same for every workspace.
 */
export function isDeviceKey(stored: string): boolean {
    return DEVICE_KEYS.has(stored) || stored.startsWith(SIDEBARS);
}
