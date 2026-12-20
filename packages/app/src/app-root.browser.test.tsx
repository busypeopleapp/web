import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useLocation } from 'react-router';

import { WorkspaceRoot } from '@busypeople/app/app-root';
import { CallLayer } from '@busypeople/app/pages/workspace/chats/call-layer';
import type { IPlatform } from '@busypeople/app/platform/context';
import type { HTTPAdapter } from '@busypeople/lib/http/logged-axios';
import type { IWebSocketLike } from '@busypeople/lib/realtime/client';
import { DEFAULT_WORK_HOURS } from '@busypeople/lib/work-hours/schedule';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useBPIsReady from '@busypeople/ui/hooks/bp/use-is-ready';
import callsDefault from '@busypeople/ui/hooks/calls/default';
import useCalls from '@busypeople/ui/hooks/calls/use';
import chatsDefault from '@busypeople/ui/hooks/chats/default';
import useChats from '@busypeople/ui/hooks/chats/use';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import type {
    ISessionSource,
    ISourceSession,
    ITransport,
} from '@busypeople/ui/hooks/transport/context';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { afterEach, describe, expect, it, vi } from 'vitest';

const API = 'https://api.example.test';

/** The sockets the made-up servers opened, the last one last. */
const sockets: IWebSocketLike[] = [];

/** A workspace of the made-up server, and its signed-in user. */
interface IWorkspace {
    email: string;
    id: string;
    name: string;
    slug: string;
    user: string;
}

const ACME: IWorkspace = {
    email: 'ada@example.test',
    id: 'w1',
    name: 'Acme',
    slug: 'acme',
    user: 'u1',
};
const GLOBEX: IWorkspace = {
    email: 'bob@example.test',
    id: 'w2',
    name: 'Globex',
    slug: 'globex',
    user: 'u2',
};

/** A made-up server: the workspace (in the state given), and little else. */
function transport(
    state: string,
    signedIn = true,
    workspace: IWorkspace = ACME,
): ITransport {
    const answers: Record<string, unknown> = {
        '/realtime/tickets': { ticket: 't1' },
        '/settings/public': {
            list: [],
            mailing_enabled: false,
            pdf_enabled: false,
            realtime_enabled: true,
        },
        '/workspaces/work-hours': DEFAULT_WORK_HOURS,
        [`/workspaces/by_slug/${workspace.slug}`]: {
            id: workspace.id,
            name: workspace.name,
            slug: workspace.slug,
            state,
        },
    };
    const adapter: HTTPAdapter = (config) => {
        const { pathname } = new URL(config.url ?? '/', API);
        return Promise.resolve({
            config,
            data: answers[pathname] ?? { list: [] },
            headers: {},
            status: 200,
            statusText: '',
        });
    };
    const createSocket = (): IWebSocketLike => {
        const socket: IWebSocketLike = {
            close: () => undefined,
            onclose: null,
            onerror: null,
            onmessage: null,
            onopen: null,
            send: () => undefined,
        };
        sockets.push(socket);
        return socket;
    };
    // The platform holds the session (the desktop app).
    const session: ISessionSource = {
        current: () =>
            Promise.resolve(
                signedIn
                    ? ({
                          session: {
                              expire: '2999-01-01T00:00:00Z',
                              id: `s-${workspace.id}`,
                              workspace: workspace.id,
                          },
                          user: { email: workspace.email, id: workspace.user },
                      } as unknown as ISourceSession)
                    : null,
            ),
        expire: () => undefined,
        refresh: () => Promise.resolve(),
        signIn: () => Promise.resolve(),
        signOut: () => Promise.resolve(),
        subscribe: () => () => undefined,
    };
    return { adapter, createSocket, session };
}

/** The desktop's platform, with a workspace open. */
const platformOf = (slug: string) =>
    ({
        ...platform,
        host: { kind: 'workspace', slug },
        pageURL: (path: string) => `https://${slug}.example.test${path}`,
    }) as IPlatform;

const platform = {
    appDomain: 'example.test',
    host: { kind: 'workspace', slug: 'acme' },
    instanceURL: (path = '/') => `https://admin.example.test${path}`,
    kind: 'desktop',
    leave: () => undefined,
    notify: () => undefined,
    openExternal: () => undefined,
    pageURL: (path: string) => `https://acme.example.test${path}`,
    reload: () => undefined,
    routing: {
        createRouter: () => {
            throw new Error('no pages here');
        },
        pathname: () => '/',
        replacePath: () => undefined,
    },
    setBadge: () => undefined,
    version: 'dev',
    workspaceURL: (slug: string, path = '/') =>
        `https://${slug}.example.test${path}`,
} as IPlatform;

/** What the platform renders: what the providers give it. */
function Content() {
    const calls = useCalls();
    const chats = useChats();
    const realtime = useRealtime();
    const { pathname } = useLocation();
    return (
        <dl>
            <dt>calls</dt>
            <dd>{calls.join === callsDefault.join ? 'default' : 'real'}</dd>
            <dt>chats</dt>
            <dd>{chats === chatsDefault ? 'default' : 'real'}</dd>
            <dt>realtime</dt>
            <dd>
                {realtime.subscribe === realtimeDefault.subscribe
                    ? 'default'
                    : 'real'}
            </dd>
            <dt>location</dt>
            <dd>{pathname}</dd>
        </dl>
    );
}

const ACME_PLATFORM = platformOf(ACME.slug);
const GLOBEX_PLATFORM = platformOf(GLOBEX.slug);

let root: null | Root = null;
let host: HTMLElement | null = null;

/** Renders the root for a workspace in a state. */
async function render(state: string, signedIn = true) {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    const value = transport(state, signedIn);
    await act(async () => {
        root!.render(
            <WorkspaceRoot
                platform={platform}
                serverURL={API}
                transport={value}
            >
                <Content />
            </WorkspaceRoot>,
        );
        await Promise.resolve();
    });
    return host;
}

/** A tree's workspace and user, once ready. */
function Who() {
    const ready = useBPIsReady();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    return (
        <p>{ready ? `${workspace?.name} as ${user?.email}` : 'not ready'}</p>
    );
}

/** Two workspaces' trees in one page, as the desktop app renders them. */
function TwoWorkspaces({ globex }: { globex: boolean }) {
    // Made once: a transport is the same object on every render.
    const [transports] = React.useState(() => ({
        acme: transport('active', true, ACME),
        globex: transport('active', true, GLOBEX),
    }));
    return (
        <>
            <section aria-label="acme">
                <WorkspaceRoot
                    platform={ACME_PLATFORM}
                    serverURL={API}
                    storageScope={ACME.id}
                    transport={transports.acme}
                >
                    <Who />
                    <Content />
                </WorkspaceRoot>
            </section>
            {globex && (
                <section aria-label="globex">
                    <WorkspaceRoot
                        platform={GLOBEX_PLATFORM}
                        serverURL={API}
                        setsTimeZone={false}
                        storageScope={GLOBEX.id}
                        transport={transports.globex}
                    >
                        <Who />
                    </WorkspaceRoot>
                </section>
            )}
        </>
    );
}

/** Lets the providers load, for what must not show. */
async function settle() {
    await act(() => new Promise((resolve) => setTimeout(resolve, 1_000)));
}

afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
    sockets.length = 0;
});

describe('WorkspaceRoot', () => {
    it('renders its content inside the workspace providers, and no page', async () => {
        const shown = await render('active');
        await vi.waitFor(() =>
            expect(shown.querySelector('dl')?.textContent).toContain(
                'callsreal',
            ),
        );
        const text = shown.textContent;
        expect(text).toContain('chatsreal');
        expect(text).toContain('realtimereal');
        expect(text).toContain('location/');
        // No page, nor the dashboard around one.
        expect(shown.querySelector('nav')).toBeNull();
        // The content, and the toasts' region only.
        const others = [...shown.children].filter((c) => c.tagName !== 'DL');
        expect(others.map((c) => c.getAttribute('aria-label'))).toEqual([
            expect.stringMatching(/^Notifications/),
        ]);
    });

    it('renders nothing in a read-only workspace', async () => {
        const shown = await render('read_only');
        await settle();
        expect(shown.querySelector('dl')).toBeNull();
    });

    it('renders nothing in a locked workspace', async () => {
        const shown = await render('locked');
        await settle();
        expect(shown.querySelector('dl')).toBeNull();
    });

    it('renders nothing signed out', async () => {
        const shown = await render('active', false);
        await settle();
        expect(shown.querySelector('dl')).toBeNull();
    });

    it('runs several workspaces side by side, each its own', async () => {
        host = document.createElement('div');
        document.body.append(host);
        root = createRoot(host);
        await act(async () => {
            root!.render(<TwoWorkspaces globex />);
            await Promise.resolve();
        });
        const shown = host;
        const text = (name: string) =>
            shown.querySelector(`[aria-label="${name}"]`)?.textContent ?? '';
        // Both ready, each with its own workspace and user.
        await vi.waitFor(() => {
            expect(text('acme')).toContain('Acme as ada@example.test');
            expect(text('globex')).toContain('Globex as bob@example.test');
        });
        expect(text('acme')).toContain('callsreal');

        // One gone: the other still works.
        await act(async () => {
            root!.render(<TwoWorkspaces globex={false} />);
            await Promise.resolve();
        });
        await settle();
        expect(shown.querySelector('[aria-label="globex"]')).toBeNull();
        expect(text('acme')).toContain('Acme as ada@example.test');
        expect(text('acme')).toContain('chatsreal');
    });
});

/** The server tells a socket of a video call ringing for Ada. */
function ringACall(socket: IWebSocketLike) {
    socket.onopen?.({});
    socket.onmessage?.({
        data: JSON.stringify({
            chat: 'c1',
            data: {
                data: {
                    id: 'call-1',
                    kind: 'video',
                    participants: [],
                    ring: true,
                    started_at: new Date().toISOString(),
                    started_by: 'u9',
                },
                type: 'call.started',
            },
            type: 'chat.event',
            workspace: ACME.id,
        }),
    });
}

/**
 * The incoming-call dialog of `CallLayer` in a `WorkspaceRoot`, once a call
 * rings, and the workspace it says (null: none).
 */
async function ringing(severalWorkspaces?: boolean) {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    const value = transport('active');
    await act(async () => {
        root!.render(
            <WorkspaceRoot
                platform={{ ...platform, severalWorkspaces }}
                serverURL={API}
                transport={value}
            >
                <CallLayer />
            </WorkspaceRoot>,
        );
        await Promise.resolve();
    });
    const socket = await vi.waitFor(
        () => {
            const opened = sockets.at(-1);
            if (!opened) throw new Error('no socket yet');
            return opened;
        },
        { timeout: 5_000 },
    );
    // Told again until the providers follow the calls.
    const dialog = await vi.waitFor(
        () => {
            act(() => ringACall(socket));
            const found = document.body.querySelector<HTMLElement>(
                '[data-slot="dialog-content"]',
            );
            if (!found) throw new Error('no incoming-call dialog');
            return found;
        },
        { timeout: 5_000 },
    );
    expect(dialog.textContent).toContain('Incoming video call');
    return dialog.querySelector('[data-slot="incoming-call-workspace"]');
}

describe('CallLayer', () => {
    it('names the workspace of a call ringing when the window shows several', async () => {
        const named = await ringing(true);
        expect(named?.textContent).toContain('Acme');
    });

    it('names no workspace in a window of one', async () => {
        expect(await ringing()).toBeNull();
        act(() => root?.unmount());
        host?.remove();
        root = null;
        sockets.length = 0;
        expect(await ringing(false)).toBeNull();
    });
});
