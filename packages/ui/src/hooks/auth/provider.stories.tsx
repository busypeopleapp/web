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
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';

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
