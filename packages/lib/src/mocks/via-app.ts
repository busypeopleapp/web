/**
 * Development mock of the marks of content written by AI apps (`via_app`,
 * `created_via_app`, `updated_via_app`), until the server sends them. Turned
 * on with the OAuth mock (`localStorage['busypeople:oauth-mock']`, see
 * `@busypeople/lib/mocks/oauth`).
 *
 * It decorates the server's real answers: about one task, activity, page,
 * version, paragraph revision, message and event in three gets a mark
 * (Claude, with a logo), and one in seven an app gone from the server (no
 * id, no logo). Encrypted messages never do. A field the server already
 * sends is kept as it is.
 *
 * The workspace setting `mcp.show_ai_content` is added to
 * `GET /workspaces/settings` (kept in `localStorage`) and changed through
 * `PATCH /workspaces/settings`, unless the server lists it already.
 */
import type { IViaApp } from '@busypeople/lib/mcp/via-app';
import type { WorkspacesWorkspaceSettingsOutput } from '@busypeople/server/client/api';

import type { AxiosInstance } from 'axios';

/** Where the mock keeps `mcp.show_ai_content`. */
const SHOW_STORAGE_KEY = 'busypeople:oauth-mock:show-ai-content';
const SHOW_KEY = 'mcp.show_ai_content';

const CLAUDE_LOGO =
    'data:image/svg+xml,' +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#d97757"/><text x="32" y="43" font-family="sans-serif" font-size="30" font-weight="700" fill="#fff" text-anchor="middle">C</text></svg>',
    );

/** The apps the mock marks content with. */
export const VIA_APP_MOCK_APPS = {
    claude: {
        id: '00000000-0000-4000-8000-0000000000c1',
        logo_uri: CLAUDE_LOGO,
        name: 'Claude',
    },
    gone: { id: null, logo_uri: null, name: 'Old app' },
} satisfies Record<string, IViaApp>;

/** The app an item gets, from its id: the same on every read. */
export function viaAppMockFor(id: string): IViaApp | null {
    let h = 0;
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
    const n = Math.abs(h);
    if (n % 7 === 1) return VIA_APP_MOCK_APPS.gone;
    return n % 3 === 0 ? VIA_APP_MOCK_APPS.claude : null;
}

type Item = Record<string, unknown>;

/** Sets `field` from the item's id, unless the server sent it. */
function mark(item: Item, ...fields: string[]): void {
    if (typeof item.id !== 'string') return;
    for (const f of fields) {
        if (!(f in item)) item[f] = viaAppMockFor(item.id);
    }
}

/** The items of an answer: its list, or itself. */
function items(data: unknown): Item[] {
    if (!data || typeof data !== 'object') return [];
    const d = data as { list?: unknown };
    return Array.isArray(d.list) ? (d.list as Item[]) : [data as Item];
}

/** Marks what an answer of `path` holds, by route. */
export function markViaApp(path: string, data: unknown): void {
    if (/^\/projects\/[^/]+\/activities$/.test(path)) {
        for (const a of items(data)) mark(a, 'via_app');
        return;
    }
    if (/^\/projects\/(?:[^/]+\/)?tasks(?:\/|$)/.test(path)) {
        for (const t of items(data)) {
            if ('number' in t) mark(t, 'created_via_app', 'updated_via_app');
        }
        return;
    }
    if (/^\/documents\/[^/]+\/versions(?:\/[^/]+)?$/.test(path)) {
        for (const v of items(data)) mark(v, 'via_app');
        return;
    }
    if (/^\/documents\/[^/]+\/blocks\/[^/]+\/history$/.test(path)) {
        for (const r of items(data)) mark(r, 'via_app');
        return;
    }
    if (/^\/documents(?:\/[^/]+)?$/.test(path)) {
        for (const d of items(data)) {
            mark(d, 'created_via_app', 'updated_via_app');
        }
        return;
    }
    if (
        path === '/chats/search' ||
        /^\/chats\/[^/]+\/(?:messages|threads)/.test(path)
    ) {
        for (const m of items(data)) {
            // Encrypted messages: never written by an app.
            if ('seq' in m && !m.ciphertext) mark(m, 'via_app');
            else if ('seq' in m && !('via_app' in m)) m.via_app = null;
        }
        return;
    }
    if (/^\/calendars\/events\/[^/]+$/.test(path)) {
        for (const e of items(data)) {
            mark(e, 'created_via_app', 'updated_via_app');
        }
        return;
    }
    if (/^\/calendars\/[^/]+\/events$/.test(path)) {
        for (const o of items(data)) {
            if (o.details && typeof o.details === 'object') {
                mark(o.details as Item, 'created_via_app', 'updated_via_app');
            }
        }
    }
}

/** A request's JSON body: still an object, or already text. */
const readBody = (data: unknown): unknown =>
    typeof data === 'string' ? JSON.parse(data) : (data ?? {});

/**
 * Marks some content as written by AI apps, and adds the setting that
 * shows the marks, on an axios instance.
 */
export function installViaAppMock(
    http: AxiosInstance,
    { storage }: { storage?: Pick<Storage, 'getItem' | 'setItem'> },
): void {
    // A server that knows the setting keeps it; unknown until it answers.
    let serverKnows = false;
    const shown = () => storage?.getItem(SHOW_STORAGE_KEY) !== 'false';

    http.interceptors.request.use((config) => {
        const method = (config.method ?? 'get').toLowerCase();
        const path = new URL(config.url ?? '/', 'http://mock').pathname;
        if (
            !serverKnows &&
            path === '/workspaces/settings' &&
            method === 'patch'
        ) {
            const body = readBody(config.data) as {
                settings?: Record<string, null | string>;
            };
            if (body.settings && SHOW_KEY in body.settings) {
                const value = body.settings[SHOW_KEY];
                // Reset (null): its default, on.
                storage?.setItem(SHOW_STORAGE_KEY, String(value !== 'false'));
                delete body.settings[SHOW_KEY];
                if (Object.keys(body.settings).length === 0) {
                    config.method = 'get';
                    config.data = undefined;
                } else {
                    config.data = JSON.stringify(body);
                }
            }
        }
        return config;
    });

    http.interceptors.response.use((response) => {
        const method = (response.config.method ?? 'get').toLowerCase();
        const path = new URL(response.config.url ?? '/', 'http://mock')
            .pathname;
        if (path === '/workspaces/settings') {
            const data = response.data as
                WorkspacesWorkspaceSettingsOutput | undefined;
            if (!Array.isArray(data?.list)) return response;
            if (data.list.some((s) => s.key === SHOW_KEY)) {
                serverKnows = true;
                return response;
            }
            const plan =
                data.list.find((s) => s.key === 'mcp.enabled')?.available ??
                true;
            const on = shown();
            data.list.push({
                available: plan,
                category: 'mcp',
                customized: !on,
                default: 'true',
                description:
                    'Marks the tasks, pages, messages and events members wrote with an AI app, and their history.',
                feature: 'mcp',
                key: SHOW_KEY,
                kind: 'bool',
                title: 'Show content written by AI apps',
                value: String(on),
            });
            return response;
        }
        if (method === 'get') markViaApp(path, response.data);
        return response;
    });
}
