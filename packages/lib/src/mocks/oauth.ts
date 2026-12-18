/**
 * TEMPORARY: a development mock of the OAuth (MCP) endpoints, until the
 * server serves them. Remove this file (and `oauth.test.ts`), the
 * `configureHTTP` line of `apps/web/src/main.tsx`, and the stories' imports
 * of the fixtures once it does.
 *
 * Turned on from the devtools console, in development only, then reload:
 *
 * - `localStorage['busypeople:oauth-mock'] = 'on'`: every endpoint, the
 *   plan includes MCP;
 * - `localStorage['busypeople:oauth-mock'] = 'no-plan'`: the plan leaves
 *   MCP out;
 * - `localStorage.removeItem('busypeople:oauth-mock')`: off.
 *
 * Consent requests to open: `/consent?request=<id>` with an id of
 * `OAUTH_MOCK_REQUEST_IDS` (demo, read-only, cursor,
 * expired, other-workspace). The workspace setting `mcp.enabled` is
 * added to `GET /workspaces/settings` (and kept in `localStorage`), and
 * changed through `PATCH /workspaces/settings`, unless the server lists
 * it already (its `feat/mcp`): then the server keeps it. The instance setting
 * `mcp.calls_per_minute` (category `mcp`) is added to `GET /settings` and
 * `GET /settings/categories`, and read and changed through
 * `/settings/mcp.calls_per_minute` (kept in `localStorage` too), unless the
 * server has its own `mcp` category or that setting.
 */
import { isScopeBlocked } from '@busypeople/lib/oauth/scopes';
import type {
    OauthCallOutput,
    OauthGrantOutput,
    OauthRequestOutput,
    SettingsCategoriesOutput,
    SettingsSettingOutput,
    SettingsSettingsOutput,
    WorkspacesWorkspaceSettingsOutput,
} from '@busypeople/server/client/api';

import {
    AxiosError,
    AxiosHeaders,
    type AxiosInstance,
    type AxiosResponse,
    type InternalAxiosRequestConfig,
} from 'axios';

/** The `localStorage` key turning the mock on. */
export const OAUTH_MOCK_STORAGE_KEY = 'busypeople:oauth-mock';

/** Where the mock keeps `mcp.enabled`. */
const MCP_ENABLED_STORAGE_KEY = 'busypeople:oauth-mock:mcp-enabled';

/** The instance setting the mock adds, and where it keeps its value. */
const CALLS_PER_MINUTE_KEY = 'mcp.calls_per_minute';
const CALLS_PER_MINUTE_STORAGE_KEY = 'busypeople:oauth-mock:calls-per-minute';

/** The consent requests the mock knows, by the state they show. */
const OAUTH_MOCK_REQUEST_IDS = {
    /** Asks to read and write; available unless the plan leaves MCP out. */
    demo: 'demo',
    /** Doesn't exist anymore (404). */
    expired: 'expired',
    /** Belongs to another workspace (403). */
    otherWorkspace: 'other-workspace',
    /** Asks to read only. */
    readOnly: 'read-only',
    /** From an app with its own scheme: `cursor` as the redirect host. */
    scheme: 'cursor',
} as const;

/**
 * A logo as the API would serve it (an image the web app may load): a
 * colored tile with a letter, inline, since nothing serves files here.
 */
export function oauthMockLogo(letter: string, color: string): string {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${color}"/><text x="32" y="43" font-family="sans-serif" font-size="30" font-weight="700" fill="#fff" text-anchor="middle">${letter}</text></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** A client asking for access. */
const OAUTH_MOCK_CLIENT = {
    logo_uri: oauthMockLogo('C', '#d97757'),
    name: 'Claude',
    uri: 'https://claude.ai',
};

/** A consent request, as `GET /oauth/requests/{id}` answers it. */
export function oauthMockRequest(
    overrides: Partial<OauthRequestOutput> = {},
): OauthRequestOutput {
    return {
        available: true,
        client: OAUTH_MOCK_CLIENT,
        id: OAUTH_MOCK_REQUEST_IDS.demo,
        redirect_host: 'claude.ai',
        resource: 'mcp',
        scopes: ['mcp:read', 'mcp:write', 'mcp:invite'],
        workspace: {
            id: '00000000-0000-4000-8000-000000000001',
            name: 'Acme',
            slug: 'acme',
        },
        ...overrides,
    };
}

/** The user's grants, as `GET /oauth/grants` answers them. */
export function oauthMockGrants(): OauthGrantOutput[] {
    return [
        {
            calls_30d: 42,
            client: OAUTH_MOCK_CLIENT,
            created_at: '2026-11-20T08:00:00Z',
            id: '00000000-0000-4000-8000-0000000000a1',
            last_used_at: '2026-12-03T09:12:00Z',
            resource: 'mcp',
            scopes: ['mcp:read', 'mcp:write', 'mcp:invite'],
        },
        {
            calls_30d: 3,
            client: {
                logo_uri: null,
                name: 'Cursor',
                uri: 'https://cursor.com',
            },
            created_at: '2026-11-28T14:30:00Z',
            id: '00000000-0000-4000-8000-0000000000a2',
            last_used_at: '2026-11-29T10:00:00Z',
            resource: 'mcp',
            scopes: ['mcp:read'],
        },
        {
            calls_30d: 0,
            client: {
                logo_uri: oauthMockLogo('G', '#10a37f'),
                name: 'ChatGPT',
            },
            created_at: '2026-12-02T17:45:00Z',
            id: '00000000-0000-4000-8000-0000000000a3',
            last_used_at: null,
            resource: 'mcp',
            scopes: ['mcp:read', 'mcp:write'],
        },
        {
            // The same app again, for another resource (one grant each).
            calls_30d: 1,
            client: OAUTH_MOCK_CLIENT,
            created_at: '2026-12-01T11:00:00Z',
            id: '00000000-0000-4000-8000-0000000000a4',
            last_used_at: '2026-12-01T11:05:00Z',
            resource: 'files',
            scopes: ['files:read'],
        },
    ];
}

/** One of each kind of call, repeated to fill pages. */
const CALL_KINDS: Omit<OauthCallOutput, 'created_at' | 'id'>[] = [
    {
        duration_ms: 84,
        error_message: null,
        outcome: 'ok',
        target: { id: 't1', label: '#42 Fix login', type: 'task' },
        tool: 'update_task',
    },
    {
        duration_ms: 120,
        error_message: null,
        outcome: 'ok',
        target: null,
        tool: 'search_documents',
    },
    {
        duration_ms: 35,
        error_message: null,
        outcome: 'ok',
        target: {
            id: '00000000-0000-4000-8000-0000000000d1',
            label: 'Onboarding guide',
            type: 'document',
        },
        tool: 'get_document',
    },
    {
        duration_ms: 12,
        error_message: 'You can’t post in this channel.',
        outcome: 'denied',
        target: {
            id: '00000000-0000-4000-8000-0000000000c1',
            label: 'general',
            type: 'channel',
        },
        tool: 'post_message',
    },
    {
        duration_ms: 2,
        error_message: null,
        outcome: 'rate_limited',
        target: null,
        tool: 'list_tasks',
    },
    {
        duration_ms: 301,
        error_message: 'The event overlaps another one.',
        outcome: 'error',
        target: {
            id: '00000000-0000-4000-8000-0000000000e1',
            label: 'Weekly sync',
            type: 'event',
        },
        tool: 'create_event',
    },
    {
        duration_ms: 41,
        error_message: null,
        outcome: 'ok',
        target: {
            id: '00000000-0000-4000-8000-0000000000b1',
            label: 'Website',
            type: 'project',
        },
        tool: 'get_project',
    },
    {
        duration_ms: 63,
        error_message: null,
        outcome: 'ok',
        target: { id: 't2', label: '#57 Ship the beta', type: 'task' },
        tool: 'move_task',
    },
    {
        duration_ms: 28,
        error_message: null,
        outcome: 'ok',
        target: {
            id: '00000000-0000-4000-8000-0000000000b1',
            label: 'Website',
            type: 'project',
        },
        tool: 'list_sprints',
    },
    {
        duration_ms: 9,
        error_message: null,
        outcome: 'ok',
        target: null,
        tool: 'summarize_week',
    },
    {
        duration_ms: 57,
        error_message: null,
        outcome: 'ok',
        // A kind of object the app doesn't know yet.
        target: { id: 'm1', label: 'Q1 launch', type: 'milestone' },
        tool: 'get_milestone',
    },
];

/**
 * A grant's calls, newest first, as `GET /oauth/grants/{id}/calls` answers
 * them: `count` of them, one every 7 minutes before `from`.
 */
export function oauthMockCalls(
    count: number,
    from = Date.parse('2026-12-03T09:12:00Z'),
): OauthCallOutput[] {
    return Array.from({ length: count }, (_, i) => ({
        ...CALL_KINDS[i % CALL_KINDS.length],
        created_at: new Date(from - i * 7 * 60_000).toISOString(),
        id: `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`,
    }));
}

/** `items=10-19` → [10, 19]; the whole list without a range. */
export function parseItemsRange(
    range: unknown,
    total: number,
): [number, number] {
    const match =
        typeof range === 'string' ? /^items=(\d+)-(\d+)$/.exec(range) : null;
    if (!match) return [0, Math.max(0, total - 1)];
    return [Number(match[1]), Number(match[2])];
}

interface IOAuthMockOptions {
    /** Delay of each answer, in ms, to see the loading states. */
    latency?: number;
    /** Whether the workspace's plan includes MCP. */
    plan: boolean;
    /** Where `mcp.enabled` is kept (`localStorage` in the app). */
    storage?: Pick<Storage, 'getItem' | 'setItem'>;
}

/** A request's JSON body: still an object, or already text. */
const readBody = (data: unknown): unknown =>
    typeof data === 'string' ? JSON.parse(data) : (data ?? {});

type Answer = {
    data?: unknown;
    headers?: Record<string, string>;
    status: number;
};

/**
 * Answers the OAuth endpoints from fixtures, and adds `mcp.enabled` to the
 * workspace settings, on an axios instance.
 */
export function installOAuthMock(
    http: AxiosInstance,
    { latency = 300, plan, storage }: IOAuthMockOptions,
): void {
    let grants = oauthMockGrants();
    const calls = new Map<string, OauthCallOutput[]>([
        [grants[0].id, oauthMockCalls(120)],
        [grants[1].id, oauthMockCalls(3)],
    ]);
    const answered = new Set<string>();
    // A server that knows the MCP settings (its `feat/mcp`) keeps them: the
    // mock then only reads them. Unknown until its answers say so.
    let serverEnabled: boolean | undefined;
    let serverPlan: boolean | undefined;
    // `no-plan` wins: it is there to see that case.
    const hasPlan = () => plan && (serverPlan ?? true);
    let serverHasInstanceSetting = false;
    const enabled = () =>
        serverEnabled ?? storage?.getItem(MCP_ENABLED_STORAGE_KEY) === 'true';

    const error = (status: number, type: string, message: string): Answer => ({
        data: { message, type },
        status,
    });

    const route = (
        method: string,
        path: string,
        config: InternalAxiosRequestConfig,
    ): Answer | null => {
        let m = /^\/oauth\/requests\/([^/]+)$/.exec(path);
        if (m) {
            const id = decodeURIComponent(m[1]);
            if (
                id === OAUTH_MOCK_REQUEST_IDS.expired ||
                !Object.values(OAUTH_MOCK_REQUEST_IDS).includes(id as never)
            ) {
                return error(404, 'NotFound', 'No such request, or it expired');
            }
            if (id === OAUTH_MOCK_REQUEST_IDS.otherWorkspace) {
                return error(
                    403,
                    'Forbidden',
                    'The request belongs to another workspace',
                );
            }
            const request = oauthMockRequest({
                available: hasPlan() && enabled(),
                ...(id === OAUTH_MOCK_REQUEST_IDS.scheme
                    ? {
                          client: {
                              logo_uri: null,
                              name: 'Cursor',
                              uri: 'https://cursor.com',
                          },
                          redirect_host: 'cursor',
                      }
                    : {}),
                id,
                scopes:
                    id === OAUTH_MOCK_REQUEST_IDS.readOnly
                        ? ['mcp:read']
                        : ['mcp:read', 'mcp:write', 'mcp:invite'],
                unavailable_reason: !hasPlan()
                    ? 'plan'
                    : enabled()
                      ? undefined
                      : 'disabled',
            });
            if (method === 'get') return { data: request, status: 200 };
            if (method === 'post') {
                if (answered.has(id)) {
                    return error(
                        409,
                        'Conflict',
                        'The request was already answered',
                    );
                }
                const body = readBody(config.data) as {
                    approve?: boolean;
                    scopes?: string[];
                };
                // The server's rules: approving needs the resource, and the
                // approved scopes are among those asked, with the base one
                // and those they need.
                const scopes = body.scopes ?? request.scopes;
                if (body.approve && !request.available) {
                    return error(
                        403,
                        'Forbidden',
                        'apps cannot be connected to this workspace now',
                    );
                }
                if (
                    body.approve &&
                    (!scopes.includes('mcp:read') ||
                        scopes.some(
                            (s) =>
                                !request.scopes.includes(s) ||
                                isScopeBlocked(s, scopes),
                        ))
                ) {
                    return {
                        data: {
                            fields: {
                                scopes: [
                                    'among the requested scopes, with the base scope (mcp:read for MCP)',
                                ],
                            },
                            message: 'invalid request',
                            type: 'InvalidRequest',
                        },
                        status: 400,
                    };
                }
                answered.add(id);
                const callback =
                    id === OAUTH_MOCK_REQUEST_IDS.scheme
                        ? 'cursor://anysphere.cursor-retrieval/oauth/callback'
                        : 'https://claude.ai/api/mcp/auth_callback';
                return {
                    data: {
                        redirect_url: body.approve
                            ? `${callback}?code=mock-${scopes.join('+')}&state=mock`
                            : `${callback}?error=access_denied&state=mock`,
                    },
                    status: 200,
                };
            }
        }
        if (path === '/oauth/grants' && method === 'get') {
            return { data: { list: grants }, status: 200 };
        }
        m = /^\/oauth\/grants\/([^/]+)(\/calls)?$/.exec(path);
        if (m) {
            const id = decodeURIComponent(m[1]);
            if (!grants.some((g) => g.id === id)) {
                return error(
                    404,
                    'NotFound',
                    'No such grant for the caller in this workspace',
                );
            }
            if (!m[2] && method === 'delete') {
                grants = grants.filter((g) => g.id !== id);
                return { status: 204 };
            }
            if (m[2] && method === 'get') {
                const all = calls.get(id) ?? [];
                const [start, end] = parseItemsRange(
                    config.headers?.get?.('range') ?? config.headers?.range,
                    all.length,
                );
                const list = all.slice(start, end + 1);
                const last = start + list.length - 1;
                return {
                    data: { list },
                    headers: {
                        'content-range': `items ${start}-${Math.max(start, last)}/${all.length}`,
                    },
                    status: end + 1 >= all.length ? 200 : 206,
                };
            }
        }
        return null;
    };

    const callsPerMinuteSetting = (): SettingsSettingOutput => {
        const value = storage?.getItem(CALLS_PER_MINUTE_STORAGE_KEY) ?? '60';
        return {
            category: 'mcp',
            default: '60',
            description:
                'How many tool calls one connected app may make in a minute (1 to 1000); past it, its calls are refused.',
            key: CALLS_PER_MINUTE_KEY,
            title: 'Calls per minute and app',
            type: 'uint16',
            value,
        };
    };

    // `mcp.calls_per_minute`, which the server doesn't know: read and
    // changed here, 1 to 1000 as on the server.
    const callsPerMinute = (
        method: string,
        config: InternalAxiosRequestConfig,
    ): Answer => {
        if (method === 'patch') {
            const body = readBody(config.data) as {
                value?: string;
            };
            const n = Number(body.value);
            if (!Number.isInteger(n) || n < 1 || n > 1000) {
                return {
                    data: {
                        fields: { value: ['between 1 and 1000'] },
                        message: 'invalid request',
                        type: 'InvalidRequest',
                    },
                    status: 400,
                };
            }
            storage?.setItem(CALLS_PER_MINUTE_STORAGE_KEY, String(n));
        }
        return { data: callsPerMinuteSetting(), status: 200 };
    };

    // The OAuth endpoints: answered here, never sent.
    http.interceptors.request.use((config) => {
        const method = (config.method ?? 'get').toLowerCase();
        const path = new URL(config.url ?? '/', 'http://mock').pathname;
        const instanceSetting =
            !serverHasInstanceSetting &&
            path === `/settings/${CALLS_PER_MINUTE_KEY}` &&
            (method === 'get' || method === 'patch');
        if (path.startsWith('/oauth/') || instanceSetting) {
            const answer = instanceSetting
                ? callsPerMinute(method, config)
                : route(method, path, config);
            config.adapter = async () => {
                const { data, headers, status } =
                    answer ?? error(404, 'NotFound', 'Not mocked');
                const response: AxiosResponse = {
                    config,
                    data,
                    headers: new AxiosHeaders(headers),
                    status,
                    statusText: String(status),
                };
                await new Promise((resolve) => setTimeout(resolve, latency));
                if (status >= 400) {
                    throw new AxiosError(
                        `Request failed with status code ${status}`,
                        status >= 500
                            ? AxiosError.ERR_BAD_RESPONSE
                            : AxiosError.ERR_BAD_REQUEST,
                        config,
                        undefined,
                        response,
                    );
                }
                return response;
            };
            return config;
        }
        // `mcp.enabled`, when the server doesn't know it: kept here, the
        // other settings sent (none left: read them instead).
        if (
            serverEnabled === undefined &&
            path === '/workspaces/settings' &&
            method === 'patch'
        ) {
            const body = readBody(config.data) as {
                settings?: Record<string, null | string>;
            };
            if (body.settings && 'mcp.enabled' in body.settings) {
                const value = body.settings['mcp.enabled'];
                storage?.setItem(
                    MCP_ENABLED_STORAGE_KEY,
                    String(value === 'true'),
                );
                delete body.settings['mcp.enabled'];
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

    // The instance's `mcp` category and setting, added to their lists: the
    // setting on the first page only, unless filtered out.
    http.interceptors.response.use((response) => {
        const url = new URL(response.config.url ?? '/', 'http://mock');
        if (url.pathname === '/settings/categories') {
            const data = response.data as SettingsCategoriesOutput | undefined;
            if (!Array.isArray(data?.list)) return response;
            if (data.list.some((c) => c.key === 'mcp')) {
                serverHasInstanceSetting = true;
            } else if (!serverHasInstanceSetting) {
                data.list.push({ key: 'mcp', title: 'AI assistants (MCP)' });
            }
            return response;
        }
        if (url.pathname !== '/settings') return response;
        const data = response.data as SettingsSettingsOutput | undefined;
        const [start] = parseItemsRange(
            response.config.headers?.get?.('range') as string | undefined,
            Number.MAX_SAFE_INTEGER,
        );
        const categories = url.searchParams.getAll('categories');
        if (data?.list?.some((s) => s.key === CALLS_PER_MINUTE_KEY)) {
            serverHasInstanceSetting = true;
        }
        if (
            !serverHasInstanceSetting &&
            Array.isArray(data?.list) &&
            start === 0 &&
            !url.searchParams.get('search') &&
            (categories.length === 0 || categories.includes('mcp')) &&
            !data.list.some((s) => s.key === CALLS_PER_MINUTE_KEY)
        ) {
            data.list.push(callsPerMinuteSetting());
        }
        return response;
    });

    // `mcp.enabled` added to the workspace settings.
    http.interceptors.response.use((response) => {
        const path = new URL(response.config.url ?? '/', 'http://mock')
            .pathname;
        const data = response.data as
            WorkspacesWorkspaceSettingsOutput | undefined;
        if (path !== '/workspaces/settings' || !Array.isArray(data?.list)) {
            return response;
        }
        const known = data.list.find((s) => s.key === 'mcp.enabled');
        if (known) {
            serverEnabled = known.value === 'true';
            serverPlan = known.available;
        } else {
            const on = plan && enabled();
            data.list.push({
                available: plan,
                category: 'mcp',
                customized: on,
                default: 'false',
                description:
                    'Lets members connect AI apps (Claude, ChatGPT, Cursor…) to this workspace through MCP, each with their own approval.',
                feature: 'mcp',
                key: 'mcp.enabled',
                kind: 'bool',
                title: 'AI assistants (MCP)',
                value: String(on),
            });
        }
        if (data.categories && !data.categories.some((c) => c.key === 'mcp')) {
            data.categories.push({ key: 'mcp', title: 'AI assistants' });
        }
        return response;
    });
}
