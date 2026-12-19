import * as React from 'react';

import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import Storage from '@busypeople/lib/storage/Storage';
import {
    ResterrorsErrorTypeEnum,
    type SessionsApi,
} from '@busypeople/server/client/api';
import AuthProvider from '@busypeople/ui/hooks/auth/provider';
import useAuth from '@busypeople/ui/hooks/auth/use';
import StorageContext from '@busypeople/ui/hooks/storage/context';
import TransportContext, {
    type ISessionSource,
    type ISourceSession,
} from '@busypeople/ui/hooks/transport/context';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

/** What a request without an answer fails with (offline, page frozen). */
const networkError = () =>
    Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });

/** A HEAD refused: no body, only the status. */
const refused = () => ({ response: { data: '', status: 401 } });

/** A GET refused: the service says why. */
const badAuthentication = () => ({
    response: {
        data: {
            message: 'bad authentication',
            type: ResterrorsErrorTypeEnum.BadAuthentication,
        },
        status: 401,
    },
});

/** A story's world: the session API it answers with, and its providers. */
function createEnv() {
    const session = {
        session: {
            // Far from its end: checked, not refreshed.
            expire: new Date(Date.now() + 3_600_000).toISOString(),
            id: 's1',
            token: 'token',
            workspace: 'w1',
        },
        user: { email: 'ada@example.com', id: 'u1' },
    };
    // How each request answers, switched by the play functions.
    const mode = { get: 'ok', head: 'ok' };
    const answer = (how: string, data: unknown) =>
        how === 'ok'
            ? Promise.resolve({ data })
            : Promise.reject(
                  how === 'offline'
                      ? networkError()
                      : how === 'refused'
                        ? refused()
                        : badAuthentication(),
              );
    const api = {
        sessionsDelete: fn(() => Promise.resolve({ data: null })),
        sessionsGet: fn(() => answer(mode.get, session)),
        sessionsHead: fn(() => answer(mode.head, null)),
        sessionsRefreshGet: fn(() => answer(mode.get, session)),
    };
    const store = new Storage(new MemoryStorage());
    store.set('authToken', 'token', 3_600);
    const decorator = (Story: React.ComponentType) => (
        <StorageContext.Provider value={store}>
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <AuthProvider
                    createSessionsApi={() => api as unknown as SessionsApi}
                >
                    <Story />
                </AuthProvider>
            </WorkspaceContext.Provider>
        </StorageContext.Provider>
    );
    return { api, decorator, mode };
}

const Harness = () => {
    const { ready, session } = useAuth();
    return (
        <span data-testid="state">
            {!ready ? 'loading' : session ? 'signed in' : 'signed out'}
        </span>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useAuth',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** Checks on return wait a second (`SESSION_RESUME_DELAY`). */
const AFTER_RETURN = { timeout: 3_000 };

/**
 * The page comes back (resumed on a phone), once the session's effects
 * listen: they run just after it shows signed in.
 */
const comeBack = async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    document.dispatchEvent(new Event('resume'));
};

const offline = createEnv();

/**
 * The page comes back and checking the session gets no answer (the network
 * not back yet, a request dropped while frozen): still signed in, checked
 * again, and fine once it answers.
 */
export const KeepsTheSessionWithoutAnAnswer: Story = {
    decorators: [offline.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('state').textContent).toBe('signed in'),
        );
        offline.mode.head = 'offline';
        await comeBack();
        await waitFor(
            () => expect(offline.api.sessionsHead).toHaveBeenCalledOnce(),
            AFTER_RETURN,
        );
        await expect(canvas.getByTestId('state').textContent).toBe('signed in');
        offline.mode.head = 'ok';
        await comeBack();
        await waitFor(
            () => expect(offline.api.sessionsHead).toHaveBeenCalledTimes(2),
            AFTER_RETURN,
        );
        await expect(canvas.getByTestId('state').textContent).toBe('signed in');
    },
};

const ended = createEnv();

/** The page comes back and the server refuses the session: signed out. */
export const SignsOutWhenTheSessionIsRefused: Story = {
    decorators: [ended.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('state').textContent).toBe('signed in'),
        );
        ended.mode.head = 'refused';
        ended.mode.get = 'bad';
        await comeBack();
        await waitFor(
            () =>
                expect(canvas.getByTestId('state').textContent).toBe(
                    'signed out',
                ),
            AFTER_RETURN,
        );
    },
};

const loading = createEnv();
loading.mode.get = 'offline';

/**
 * Opened without network: still loading, not signed out, and signed in
 * once back online.
 */
export const WaitsForTheNetworkOnLoad: Story = {
    decorators: [loading.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(loading.api.sessionsGet).toHaveBeenCalledOnce(),
        );
        await expect(canvas.getByTestId('state').textContent).toBe('loading');
        loading.mode.get = 'ok';
        window.dispatchEvent(new Event('online'));
        await waitFor(
            () =>
                expect(canvas.getByTestId('state').textContent).toBe(
                    'signed in',
                ),
            AFTER_RETURN,
        );
    },
};

/** The session a platform holds; its token left in, to see it dropped. */
const SOURCE_SESSION = {
    session: {
        expire: new Date(Date.now() + 3_600_000).toISOString(),
        id: 's1',
        restricted: null,
        token: 'secret',
        workspace: 'w1',
    },
    user: { email: 'ada@example.com', id: 'u1' },
} as unknown as ISourceSession;

/**
 * A platform that owns the session (the desktop app): the session it
 * holds, changed by the play functions, and the providers around.
 */
function createSourceEnv(initial: ISourceSession | null) {
    let held = initial;
    const listeners = new Set<() => void>();
    const source = {
        current: fn(() => Promise.resolve(held)),
        expire: fn(() => {
            held = null;
        }),
        refresh: fn(() => Promise.resolve()),
        signIn: fn(() => Promise.resolve()),
        signOut: fn(() => {
            held = null;
            for (const listener of listeners) listener();
            return Promise.resolve();
        }),
        subscribe: fn((listener: () => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        }),
    } satisfies ISessionSource;
    /** The platform changed the session (signed in, refreshed, out). */
    const change = (next: ISourceSession | null) => {
        held = next;
        for (const listener of listeners) listener();
    };
    // Never used with a source: the token, the checks and the refreshes
    // are the platform's.
    const store = new Storage(new MemoryStorage());
    const createSessionsApi = fn(() => {
        throw new Error('no session request with a source');
    });
    const decorator = (Story: React.ComponentType) => (
        <StorageContext.Provider value={store}>
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <TransportContext.Provider value={{ session: source }}>
                    <AuthProvider createSessionsApi={createSessionsApi}>
                        <Story />
                    </AuthProvider>
                </TransportContext.Provider>
            </WorkspaceContext.Provider>
        </StorageContext.Provider>
    );
    return { change, createSessionsApi, decorator, source, store };
}

/** What the app sees of the platform's session, and its actions. */
const SourceHarness = () => {
    const auth = useAuth();
    const [thrown, setThrown] = React.useState('');
    return (
        <div>
            <span data-testid="state">
                {!auth.ready
                    ? 'loading'
                    : auth.signedIn
                      ? 'signed in'
                      : 'signed out'}
            </span>
            <span data-testid="token">
                {auth.session && 'token' in auth.session ? 'token' : 'none'}
            </span>
            <span data-testid="reason">{auth.signOutReason ?? ''}</span>
            <span data-testid="thrown">{thrown}</span>
            <button type="button" onClick={() => auth.expire('expired')}>
                Expire
            </button>
            <button type="button" onClick={auth.logout}>
                Log out
            </button>
            <button type="button" onClick={() => void auth.signIn?.()}>
                Sign in
            </button>
            <button
                type="button"
                onClick={() => {
                    try {
                        auth.setToken('t');
                    } catch {
                        setThrown('setToken throws');
                    }
                }}
            >
                Set token
            </button>
        </div>
    );
};

const sourceSignedIn = createSourceEnv(SOURCE_SESSION);

/**
 * The platform holds a session: signed in, without its token, with no
 * storage, no session request and no timer of the page's own; setToken
 * refuses.
 */
export const TakesTheSessionFromTheSource: Story = {
    decorators: [sourceSignedIn.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('state').textContent).toBe('signed in'),
        );
        await expect(canvas.getByTestId('token').textContent).toBe('none');
        await expect(sourceSignedIn.store.get('authToken')).toBeUndefined();
        await expect(sourceSignedIn.createSessionsApi).not.toHaveBeenCalled();
        await expect(sourceSignedIn.source.subscribe).toHaveBeenCalledOnce();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Set token' }),
        );
        await expect(canvas.getByTestId('thrown').textContent).toBe(
            'setToken throws',
        );
    },
    render: () => <SourceHarness />,
};

const sourceSignedOut = createSourceEnv(null);

/** No session on the platform: signed out, and signing in asks it. */
export const SignedOutWithTheSource: Story = {
    decorators: [sourceSignedOut.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('state').textContent).toBe('signed out'),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Sign in' }));
        await expect(sourceSignedOut.source.signIn).toHaveBeenCalledOnce();
    },
    render: () => <SourceHarness />,
};

const sourceChanging = createSourceEnv(null);

/** The platform signs in, then out: the app follows, reading it again. */
export const FollowsTheSource: Story = {
    decorators: [sourceChanging.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('state').textContent).toBe('signed out'),
        );
        sourceChanging.change(SOURCE_SESSION);
        await waitFor(() =>
            expect(canvas.getByTestId('state').textContent).toBe('signed in'),
        );
        sourceChanging.change(null);
        await waitFor(() =>
            expect(canvas.getByTestId('state').textContent).toBe('signed out'),
        );
    },
    render: () => <SourceHarness />,
};

const sourceExpired = createSourceEnv(SOURCE_SESSION);

/**
 * A request refused the session: signed out at once, the source told, the
 * reason kept for the sign-in page until the next sign-in.
 */
export const ExpiresThroughTheSource: Story = {
    decorators: [sourceExpired.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('state').textContent).toBe('signed in'),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Expire' }));
        await expect(canvas.getByTestId('state').textContent).toBe(
            'signed out',
        );
        await expect(sourceExpired.source.expire).toHaveBeenCalledWith(
            'expired',
            undefined,
        );
        await expect(canvas.getByTestId('reason').textContent).toBe('expired');
        sourceExpired.change(SOURCE_SESSION);
        await waitFor(() =>
            expect(canvas.getByTestId('state').textContent).toBe('signed in'),
        );
        await expect(canvas.getByTestId('reason').textContent).toBe('');
    },
    render: () => <SourceHarness />,
};

const sourceLogout = createSourceEnv(SOURCE_SESSION);

/** Logging out asks the platform to revoke the session: signed out. */
export const LogsOutThroughTheSource: Story = {
    decorators: [sourceLogout.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('state').textContent).toBe('signed in'),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Log out' }));
        await waitFor(() =>
            expect(canvas.getByTestId('state').textContent).toBe('signed out'),
        );
        await expect(sourceLogout.source.signOut).toHaveBeenCalledOnce();
        await expect(canvas.getByTestId('reason').textContent).toBe('');
    },
    render: () => <SourceHarness />,
};
