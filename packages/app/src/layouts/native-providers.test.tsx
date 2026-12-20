/**
 * The providers of `@busypeople/ui/hooks`, put together as the mobile app
 * does (`BusypeopleProvider` and those of `WorkspaceProviders`, the
 * camera's effects aside), mounted where React Native runs them: a
 * `window` without the DOM's events, no `document`, no `localStorage`, no
 * IndexedDB. The platform gives its transport, app state and storers.
 *
 * In Node, not in a browser (where the stories run): a browser can't take
 * its own DOM away.
 */
import type * as React from 'react';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const API = 'https://api.example.test';

/** What the made-up server answers, by method and path. */
const ANSWERS: Record<string, unknown> = {
    'get /notifications': { list: [], next_cursor: null },
    'get /notifications/unread_count': { unread: 0 },
    'get /settings/public': {
        list: [],
        mailing_enabled: false,
        pdf_enabled: false,
        realtime_enabled: true,
    },
    'get /workspaces/by_slug/acme': {
        id: 'w1',
        name: 'Acme',
        slug: 'acme',
        state: 'active',
    },
    'post /realtime/tickets': { ticket: 't1' },
};

/** The globals React Native has not: taken away for the tests. */
const BROWSER_ONLY = [
    'document',
    'localStorage',
    'indexedDB',
    'sessionStorage',
];

describe('the hooks without the DOM', () => {
    const asked: string[] = [];
    const shown: string[] = [];
    const sockets: string[] = [];

    beforeAll(() => {
        // React Native's `window` is the global object, without events.
        vi.stubGlobal('window', globalThis);
        for (const name of BROWSER_ONLY) vi.stubGlobal(name, undefined);
        // The providers' logs, written to the console whatever the level.
        for (const level of ['log', 'warn'] as const) {
            vi.spyOn(console, level).mockImplementation(() => undefined);
        }
        // Waited for as the app would, not inside `act`.
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
    });

    afterAll(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('mounts, signed in, and hears the platform', async () => {
        expect(typeof window.addEventListener).toBe('undefined');
        expect(typeof document).toBe('undefined');

        // Loaded once the globals are React Native's.
        const { createElement: h } = await import('react');
        const { create } = await import('react-test-renderer');
        const { default: AsyncMemoryStorage } =
            await import('@busypeople/lib/storage/AsyncMemoryStorage');
        const { default: MemoryStorage } =
            await import('@busypeople/lib/storage/MemoryStorage');
        const { BusypeopleProvider } = await import('@busypeople/ui/hooks');
        const { default: useBPIsReady } =
            await import('@busypeople/ui/hooks/bp/use-is-ready');
        const { default: CalendarsProvider } =
            await import('@busypeople/ui/hooks/calendars/provider');
        const { default: CallsProvider } =
            await import('@busypeople/ui/hooks/calls/provider');
        const { default: ChatsProvider } =
            await import('@busypeople/ui/hooks/chats/provider');
        const { default: BackupProvider } =
            await import('@busypeople/ui/hooks/e2ee-backup/provider');
        const { default: E2EEProvider } =
            await import('@busypeople/ui/hooks/e2ee/provider');
        const { default: CustomEmojiProvider } =
            await import('@busypeople/ui/hooks/emoji/provider');
        const { default: NotificationsProvider } =
            await import('@busypeople/ui/hooks/notifications/provider');
        const { default: PrivateChatsProvider } =
            await import('@busypeople/ui/hooks/private-chats/provider');
        const { default: RealtimeProvider } =
            await import('@busypeople/ui/hooks/realtime/provider');
        const { default: useRealtime } =
            await import('@busypeople/ui/hooks/realtime/use');
        const { default: ReferencesProvider } =
            await import('@busypeople/ui/hooks/references/provider');
        const { useTheme } = await import('@busypeople/ui/hooks/theme/use');
        const { default: TransportContext } =
            await import('@busypeople/ui/hooks/transport/context');
        const { default: WorkHoursProvider } =
            await import('@busypeople/ui/hooks/work-hours/provider');
        const { default: WorkspaceSettingsProvider } =
            await import('@busypeople/ui/hooks/workspace-settings/provider');
        const { createAppState } = await import('@busypeople/ui/lib/app-state');

        const appState = createAppState();
        const secrets = new Map<string, Uint8Array>();
        const transport = {
            adapter: (config: {
                method?: string;
                url?: string;
            }): Promise<unknown> => {
                const { pathname } = new URL(config.url ?? '/', API);
                const key = `${config.method ?? 'get'} ${pathname}`;
                asked.push(key);
                if (!(key in ANSWERS)) {
                    return Promise.reject(
                        Object.assign(new Error('Not found'), {
                            config,
                            isAxiosError: true,
                            response: {
                                config,
                                data: {
                                    message: 'Not found',
                                    type: 'NotFound',
                                },
                                headers: {},
                                status: 404,
                                statusText: 'Not Found',
                            },
                        }),
                    );
                }
                return Promise.resolve({
                    config,
                    data: ANSWERS[key],
                    headers: {},
                    status: 200,
                    statusText: 'OK',
                });
            },
            appState,
            createSocket: (url: string) => {
                sockets.push(url);
                return {
                    close: () => undefined,
                    onclose: null,
                    onerror: null,
                    onmessage: null,
                    onopen: null,
                    send: () => undefined,
                };
            },
            secrets: {
                get: (key: string) => Promise.resolve(secrets.get(key)),
                put: (key: string, value: Uint8Array) => {
                    secrets.set(key, value);
                    return Promise.resolve();
                },
                remove: (key: string) => {
                    secrets.delete(key);
                    return Promise.resolve();
                },
            },
            session: {
                current: () =>
                    Promise.resolve({
                        session: {
                            expire: '2999-01-01T00:00:00Z',
                            id: 's1',
                            workspace: 'w1',
                        },
                        user: { email: 'ada@example.test', id: 'u1' },
                    }),
                expire: () => undefined,
                refresh: () => Promise.resolve(),
                signIn: () => Promise.resolve(),
                signOut: () => Promise.resolve(),
                subscribe: () => () => undefined,
            },
            showError: (message: string) => void shown.push(message),
        };

        let state = { ready: false, realtime: '', theme: '' };
        function Probe() {
            const ready = useBPIsReady();
            const { status } = useRealtime();
            const { theme } = useTheme();
            state = { ready, realtime: status, theme };
            return null;
        }

        /** `children` inside `Provider`, with `props`. */
        const wrap = (
            providers: [React.ComponentType<never>, object?][],
            children: React.ReactNode,
        ) =>
            providers.reduceRight<React.ReactNode>(
                (inner, [Provider, props]) =>
                    h(Provider as React.ComponentType, props ?? {}, inner),
                children,
            );

        const tree = h(
            TransportContext.Provider,
            { value: transport as never },
            h(
                BusypeopleProvider,
                {
                    asyncStorer: new AsyncMemoryStorage(),
                    host: { kind: 'workspace', slug: 'acme' },
                    serverURL: API,
                    storer: new MemoryStorage(),
                    theme: { setTheme: () => undefined, theme: 'dark' },
                },
                wrap(
                    [
                        [RealtimeProvider],
                        [CustomEmojiProvider],
                        [E2EEProvider],
                        [WorkspaceSettingsProvider],
                        [WorkHoursProvider],
                        [CalendarsProvider],
                        [ChatsProvider, { workspaceAdmin: false }],
                        [BackupProvider],
                        [PrivateChatsProvider],
                        [CallsProvider, { ring: false }],
                        [ReferencesProvider],
                        [NotificationsProvider],
                    ],
                    h(Probe),
                ),
            ),
        );

        const renderer = create(tree);

        await vi.waitFor(() => expect(state.ready).toBe(true));
        await vi.waitFor(() => expect(sockets).toHaveLength(1));
        expect(state.theme).toBe('dark');

        // Back in front: notifications read again.
        const before = asked.filter((k) => k.startsWith('get /notifications'));
        appState.emit('visible');
        appState.emit('focus');
        await vi.waitFor(() =>
            expect(
                asked.filter((k) => k.startsWith('get /notifications')).length,
            ).toBeGreaterThan(before.length),
        );

        // Still no DOM: nothing was put on `window` to listen.
        expect(typeof window.addEventListener).toBe('undefined');
        expect(shown).toEqual([]);

        // Unmounted cleanly too, its effects stopped (still without DOM).
        renderer.unmount();
        await new Promise((resolve) => setTimeout(resolve, 50));
    }, 30_000);
});
