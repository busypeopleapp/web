import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useLocation } from 'react-router';

import { WorkspaceRoot } from '@busypeople/app/app-root';
import type { IPlatform } from '@busypeople/app/platform/context';
import type { HTTPAdapter } from '@busypeople/lib/http/logged-axios';
import type { IWebSocketLike } from '@busypeople/lib/realtime/client';
import { DEFAULT_WORK_HOURS } from '@busypeople/lib/work-hours/schedule';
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

import { afterEach, describe, expect, it, vi } from 'vitest';

const API = 'https://api.example.test';

/** A made-up server: the workspace (in the state given), and little else. */
function transport(state: string, signedIn = true): ITransport {
    const answers: Record<string, unknown> = {
        '/realtime/tickets': { ticket: 't1' },
        '/settings/public': {
            list: [],
            mailing_enabled: false,
            pdf_enabled: false,
            realtime_enabled: true,
        },
        '/workspaces/by_slug/acme': {
            id: 'w1',
            name: 'Acme',
            slug: 'acme',
            state,
        },
        '/workspaces/work-hours': DEFAULT_WORK_HOURS,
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
    const createSocket = (): IWebSocketLike => ({
        close: () => undefined,
        onclose: null,
        onerror: null,
        onmessage: null,
        onopen: null,
        send: () => undefined,
    });
    // The platform holds the session (the desktop app).
    const session: ISessionSource = {
        current: () =>
            Promise.resolve(
                signedIn
                    ? ({
                          session: {
                              expire: '2999-01-01T00:00:00Z',
                              id: 's1',
                              workspace: 'w1',
                          },
                          user: { email: 'ada@example.test', id: 'u1' },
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

/** Lets the providers load, for what must not show. */
async function settle() {
    await act(() => new Promise((resolve) => setTimeout(resolve, 1_000)));
}

afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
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
});
