import * as React from 'react';

import {
    type IRealtimeFrame,
    type IWebSocketLike,
    RealtimeUnavailableError,
} from '@busypeople/lib/realtime/client';
import type { RealtimeApi } from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type Session } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import PublicSettingsContext from '@busypeople/ui/hooks/public-settings/context';
import RealtimeProvider from '@busypeople/ui/hooks/realtime/provider';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import usePresence from '@busypeople/ui/hooks/realtime/use-presence';
import TransportContext, {
    type IAppState,
} from '@busypeople/ui/hooks/transport/context';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { createAppState } from '@busypeople/ui/lib/app-state';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

/** A socket the story drives: it opens on the next tick. */
class FakeSocket implements IWebSocketLike {
    onclose: ((event: { code: number; reason?: string }) => void) | null = null;
    onerror: ((event: unknown) => void) | null = null;
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onopen: ((event: unknown) => void) | null = null;
    sent: IRealtimeFrame[] = [];

    constructor(readonly url: string) {
        setTimeout(() => this.onopen?.({}), 0);
    }

    close() {}
    receive(frame: IRealtimeFrame) {
        this.onmessage?.({ data: JSON.stringify(frame) });
    }
    send(data: string) {
        this.sent.push(JSON.parse(data) as IRealtimeFrame);
    }
}

/** A story's world: its sockets, its expire spy and its providers. */
function createEnv(
    getTicket: () => Promise<string>,
    {
        appState,
        idleAfter,
        idleWhenHidden,
        realtimeEnabled = true,
        reportsIdle,
    }: {
        /** The platform's app state; the page's events otherwise. */
        appState?: IAppState;
        idleAfter?: number;
        /** Hidden is idle at once (the mobile apps). */
        idleWhenHidden?: boolean;
        realtimeEnabled?: boolean;
        /** The platform says itself when the user is idle. */
        reportsIdle?: boolean;
    } = {},
) {
    const sockets: FakeSocket[] = [];
    const expire = fn();
    const createSocket = (url: string) => {
        const socket = new FakeSocket(url);
        sockets.push(socket);
        return socket;
    };
    const realtime = {
        realtimePresenceGet: (_: string, users: string[] = []) =>
            Promise.resolve({
                data: {
                    list: users.map((user) => ({ status: 'away', user })),
                },
            }),
    } as unknown as RealtimeApi;
    const decorator = (Story: React.ComponentType) => (
        <TransportContext.Provider
            value={{ appState, idleWhenHidden, reportsIdle }}
        >
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    ready: true,
                    realtime,
                    serverURL: 'https://api.example.com',
                }}
            >
                <AuthContext.Provider
                    value={{
                        ...authDefault,
                        expire,
                        ready: true,
                        session: { token: 'token' } as Session,
                        signedIn: true,
                    }}
                >
                    <WorkspaceContext.Provider
                        value={{
                            ready: true,
                            workspace: { id: 'w1' } as Workspace,
                        }}
                    >
                        <PublicSettingsContext.Provider
                            value={{
                                get: () => undefined,
                                mailingEnabled: false,
                                pdfEnabled: false,
                                ready: true,
                                realtimeEnabled,
                                refresh: () => undefined,
                                settings: [],
                            }}
                        >
                            <RealtimeProvider
                                createSocket={createSocket}
                                getTicket={getTicket}
                                idleAfter={idleAfter}
                            >
                                <Story />
                            </RealtimeProvider>
                        </PublicSettingsContext.Provider>
                    </WorkspaceContext.Provider>
                </AuthContext.Provider>
            </APIContext.Provider>
        </TransportContext.Provider>
    );
    return { decorator, expire, sockets };
}

const Harness = () => {
    const { sendTyping, status, subscribe } = useRealtime();
    const presence = usePresence(['u1']);
    const [last, setLast] = React.useState('');
    React.useEffect(
        () => subscribe((frame) => setLast(frame.type)),
        [subscribe],
    );

    return (
        <div>
            <span data-testid="status">{status}</span>
            <span data-testid="presence">{presence.u1?.status ?? 'none'}</span>
            <span data-testid="last">{last}</span>
            <button type="button" onClick={() => sendTyping('c1')}>
                Type
            </button>
        </div>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useRealtime',
};

export default meta;
type Story = StoryObj<typeof Harness>;

const live = createEnv(() => Promise.resolve('ticket'));

export const FollowsPresence: Story = {
    decorators: [live.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('open'),
        );
        const socket = live.sockets.at(-1)!;
        await expect(socket.url).toBe(
            'wss://api.example.com/realtime?ticket=ticket',
        );
        // Fetched once through REST…
        await waitFor(() =>
            expect(canvas.getByTestId('presence').textContent).toBe('away'),
        );
        // …then followed through frames.
        socket.receive({
            data: { status: 'online', user: 'u1' },
            type: 'presence',
        });
        await waitFor(() =>
            expect(canvas.getByTestId('presence').textContent).toBe('online'),
        );
        await expect(canvas.getByTestId('last').textContent).toBe('presence');
    },
};

const typing = createEnv(() => Promise.resolve('ticket'));

export const SendsTyping: Story = {
    decorators: [typing.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('open'),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Type' }));
        await userEvent.click(canvas.getByRole('button', { name: 'Type' }));
        // Throttled: one frame.
        await expect(
            typing.sockets.at(-1)!.sent.filter((f) => f.type === 'typing'),
        ).toEqual([{ chat: 'c1', data: {}, type: 'typing', workspace: 'w1' }]);
    },
};

const ending = createEnv(() => Promise.resolve('ticket'));

export const SignsOutWhenTheSessionEnds: Story = {
    decorators: [ending.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('open'),
        );
        ending.sockets
            .at(-1)!
            .onclose?.({ code: 4401, reason: 'ended_elsewhere' });
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('ended'),
        );
        // Why, for the sign-in page.
        await expect(ending.expire).toHaveBeenCalledOnce();
        await expect(ending.expire).toHaveBeenCalledWith('ended_elsewhere');
    },
};

const signedOut = createEnv(() => Promise.resolve('ticket'));

export const SaysNothingWhenItSignedItselfOut: Story = {
    decorators: [signedOut.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('open'),
        );
        signedOut.sockets
            .at(-1)!
            .onclose?.({ code: 4401, reason: 'signed_out' });
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('ended'),
        );
        await expect(signedOut.expire).toHaveBeenCalledOnce();
        await expect(signedOut.expire).toHaveBeenCalledWith(undefined);
    },
};

const off = createEnv(() => Promise.reject(new RealtimeUnavailableError()));

export const Unavailable: Story = {
    decorators: [off.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe(
                'unavailable',
            ),
        );
        await expect(canvas.getByTestId('presence').textContent).toBe('none');
        await expect(off.sockets).toHaveLength(0);
    },
};

const disabledTicket = fn(() => Promise.resolve('ticket'));
const disabled = createEnv(disabledTicket, { realtimeEnabled: false });

/**
 * The instance says it runs no live updates: no ticket is asked and no
 * socket opened, and the app polls instead.
 */
export const DisabledOnTheInstance: Story = {
    decorators: [disabled.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe(
                'unavailable',
            ),
        );
        await expect(disabledTicket).not.toHaveBeenCalled();
        await expect(disabled.sockets).toHaveLength(0);
    },
};

/** Follows chat c9 while shown (a preview). */
const WatchHarness = () => {
    const { status, watchChat } = useRealtime();
    const [on, setOn] = React.useState(true);
    React.useEffect(() => (on ? watchChat('c9') : undefined), [on, watchChat]);
    return (
        <div>
            <span data-testid="status">{status}</span>
            <button type="button" onClick={() => setOn(false)}>
                Leave
            </button>
        </div>
    );
};

const watching = createEnv(() => Promise.resolve('ticket'));
const watchFrame = (type: string) => ({ chat: 'c9', type, workspace: 'w1' });

/**
 * A preview follows its chat: watched once open, again after a reconnect
 * (the server forgets it with the socket), unwatched on leaving.
 */
export const WatchesAChat: Story = {
    decorators: [watching.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('open'),
        );
        const first = watching.sockets.at(-1)!;
        await waitFor(() =>
            expect(first.sent).toContainEqual(watchFrame('chat.watch')),
        );
        // Lost, then back: watched again on the new socket.
        first.onclose?.({ code: 1006 });
        await waitFor(
            () => {
                const second = watching.sockets.at(-1)!;
                expect(second).not.toBe(first);
                expect(second.sent).toContainEqual(watchFrame('chat.watch'));
            },
            { timeout: 5_000 },
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
        await expect(watching.sockets.at(-1)!.sent).toContainEqual(
            watchFrame('chat.unwatch'),
        );
    },
    render: () => <WatchHarness />,
};

const backTicket = fn(() => Promise.reject(new Error('offline')));
const back = createEnv(backTicket);

/**
 * Waiting to reconnect when the page comes back (resumed from a freeze,
 * restored from the back/forward cache, back online): it tries again at
 * once, not after its backoff.
 */
export const TriesAgainWhenThePageComesBack: Story = {
    decorators: [back.decorator],
    play: async ({ canvas }) => {
        const tries = async (n: number) => {
            await waitFor(() =>
                expect(canvas.getByTestId('status').textContent).toBe(
                    'reconnecting',
                ),
            );
            await expect(backTicket).toHaveBeenCalledTimes(n);
        };
        await tries(1);
        document.dispatchEvent(new Event('resume'));
        await tries(2);
        window.dispatchEvent(
            new PageTransitionEvent('pageshow', { persisted: true }),
        );
        await tries(3);
        window.dispatchEvent(new Event('online'));
        await tries(4);
        // A first load shows the page too: not a return.
        window.dispatchEvent(
            new PageTransitionEvent('pageshow', { persisted: false }),
        );
        await tries(4);
    },
};

const platform = createAppState();
const platformTicket = fn(() => Promise.reject(new Error('offline')));
const platformBack = createEnv(platformTicket, { appState: platform });

/**
 * The platform's app state (React Native's): back in front or online, it
 * tries again at once; the page's events mean nothing then.
 */
export const TriesAgainWhenThePlatformSaysItIsBack: Story = {
    decorators: [platformBack.decorator],
    play: async ({ canvas }) => {
        const tries = async (n: number) => {
            await waitFor(() =>
                expect(canvas.getByTestId('status').textContent).toBe(
                    'reconnecting',
                ),
            );
            await expect(platformTicket).toHaveBeenCalledTimes(n);
        };
        await tries(1);
        window.dispatchEvent(new Event('online'));
        document.dispatchEvent(new Event('resume'));
        await new Promise((resolve) => setTimeout(resolve, 100));
        await tries(1);
        platform.emit('visible');
        await tries(2);
        platform.emit('online');
        await tries(3);
    },
};

// Idle after so long without input, in the stories below.
const IDLE_AFTER = 300;

/** The idle frames sent on a socket. */
const idleFrames = (socket: FakeSocket | undefined) =>
    (socket?.sent ?? [])
        .map((frame) => frame.type)
        .filter(
            (type) => type === 'presence.idle' || type === 'presence.active',
        );

const idleApp = createAppState();
const idle = createEnv(() => Promise.resolve('ticket'), {
    appState: idleApp,
    idleAfter: IDLE_AFTER,
});

/**
 * Without input for a while, the tab says once that the user is idle;
 * the first input says once they are back.
 */
export const SaysWhenIdle: Story = {
    decorators: [idle.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('open'),
        );
        const socket = idle.sockets.at(-1);
        await waitFor(() =>
            expect(idleFrames(socket)).toEqual(['presence.idle']),
        );
        await new Promise((resolve) => setTimeout(resolve, IDLE_AFTER * 2));
        await expect(idleFrames(socket)).toEqual(['presence.idle']);
        idleApp.emit('activity');
        idleApp.emit('activity');
        await expect(idleFrames(socket)).toEqual([
            'presence.idle',
            'presence.active',
        ]);
    },
};

const hiddenApp = createAppState();
const hidden = createEnv(() => Promise.resolve('ticket'), {
    appState: hiddenApp,
    idleAfter: IDLE_AFTER,
});

/** Hidden for a while, the tab is idle; shown again, it is back. */
export const IdleWhileHidden: Story = {
    decorators: [hidden.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('open'),
        );
        hiddenApp.set({ visible: false });
        hiddenApp.emit('hidden');
        const socket = hidden.sockets.at(-1);
        await waitFor(() =>
            expect(idleFrames(socket)).toEqual(['presence.idle']),
        );
        hiddenApp.set({ visible: true });
        hiddenApp.emit('visible');
        await waitFor(() =>
            expect(idleFrames(socket)).toEqual([
                'presence.idle',
                'presence.active',
            ]),
        );
    },
};

const reconnectApp = createAppState();
const reconnect = createEnv(() => Promise.resolve('ticket'), {
    appState: reconnectApp,
    idleAfter: IDLE_AFTER,
});

/** A socket that opens while the tab is idle says it at once. */
export const SaysIdleAgainAfterAReconnection: Story = {
    decorators: [reconnect.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(idleFrames(reconnect.sockets.at(-1))).toEqual([
                'presence.idle',
            ]),
        );
        const first = reconnect.sockets.at(-1);
        // Lost: the next socket, a second later, opens active.
        first?.onclose?.({ code: 1006 });
        await waitFor(() => expect(reconnect.sockets.at(-1)).not.toBe(first), {
            timeout: 3000,
        });
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('open'),
        );
        await expect(idleFrames(reconnect.sockets.at(-1))).toEqual([
            'presence.idle',
        ]);
    },
};

const desktopApp = createAppState();
const desktop = createEnv(() => Promise.resolve('ticket'), {
    appState: desktopApp,
    idleAfter: IDLE_AFTER,
    reportsIdle: true,
});

/**
 * The platform says itself when the user is idle (the desktop app, from
 * the system): the page never does.
 */
export const LeavesIdleToThePlatform: Story = {
    decorators: [desktop.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('open'),
        );
        await new Promise((resolve) => setTimeout(resolve, IDLE_AFTER * 2));
        desktopApp.emit('activity');
        await expect(idleFrames(desktop.sockets.at(-1))).toEqual([]);
    },
};

// A mobile app, in the background when its client is made.
const backgroundApp = createAppState({ visible: false });
const background = createEnv(() => Promise.resolve('ticket'), {
    appState: backgroundApp,
    idleWhenHidden: true,
});

/**
 * Hidden is idle at once on a mobile app, even for a client made in the
 * background (a session refreshed there): its socket says it first.
 */
export const IdleWhenMadeInTheBackground: Story = {
    decorators: [background.decorator],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('status').textContent).toBe('open'),
        );
        const socket = background.sockets.at(-1);
        await expect(socket?.sent[0]).toEqual({ type: 'presence.idle' });
        backgroundApp.set({ visible: true });
        backgroundApp.emit('visible');
        await expect(idleFrames(socket)).toEqual([
            'presence.idle',
            'presence.active',
        ]);
    },
};
