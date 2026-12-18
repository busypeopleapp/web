import * as React from 'react';

import type { HTTPAdapter } from '@busypeople/lib/http/logged-axios';
import type { IWebSocketLike } from '@busypeople/lib/realtime/client';
import LocalStorage from '@busypeople/lib/storage/LocalStorage';
import Storage from '@busypeople/lib/storage/Storage';
import { BusypeopleProvider } from '@busypeople/ui/hooks';
import useBPIsReady from '@busypeople/ui/hooks/bp/use-is-ready';
import RealtimeProvider from '@busypeople/ui/hooks/realtime/provider';
import TransportContext from '@busypeople/ui/hooks/transport/context';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';

const API = 'https://api.example.test';

/** What the made-up server answers, by path. */
const ANSWERS: Record<string, unknown> = {
    '/realtime/tickets': { ticket: 't1' },
    '/sessions': {
        session: {
            expire: '2999-01-01T00:00:00Z',
            token: 'token',
            workspace: 'w1',
        },
        user: { email: 'ada@example.test', id: 'u1' },
    },
    '/settings/public': {
        list: [],
        mailing_enabled: false,
        pdf_enabled: false,
        realtime_enabled: true,
    },
    '/workspaces/by_slug/acme': { id: 'w1', name: 'Acme', slug: 'acme' },
};

const asked = fn();
const adapter: HTTPAdapter = (config) => {
    const { pathname } = new URL(config.url ?? '/', API);
    asked(pathname);
    return Promise.resolve({
        config,
        data: ANSWERS[pathname] ?? {},
        headers: {},
        status: 200,
        statusText: '',
    });
};
const createSocket = fn((_url: string): IWebSocketLike => ({
    close: () => undefined,
    onclose: null,
    onerror: null,
    onmessage: null,
    onopen: null,
    send: () => undefined,
}));
const TRANSPORT = { adapter, createSocket };

function Ready() {
    const ready = useBPIsReady();
    const { workspace } = useWorkspace();
    return <p>{ready ? `Ready: ${workspace?.name}` : 'Loading'}</p>;
}

const meta: Meta = {
    beforeEach: () => {
        asked.mockClear();
        createSocket.mockClear();
        const store = new Storage(new LocalStorage());
        store.set('authToken', 'token', 3_600);
        return () => store.delete('authToken');
    },
    render: () => (
        <TransportContext.Provider value={TRANSPORT}>
            <BusypeopleProvider
                host={{ kind: 'workspace', slug: 'acme' }}
                serverURL={API}
            >
                <RealtimeProvider>
                    <Ready />
                </RealtimeProvider>
            </BusypeopleProvider>
        </TransportContext.Provider>
    ),
    title: 'Hooks/useTransport',
};

export default meta;
type Story = StoryObj;

/**
 * An app with a transport of its own: the workspace, the session, the API
 * and the realtime socket all go through it.
 */
export const EverythingGoesThroughIt: Story = {
    play: async ({ canvas }) => {
        await canvas.findByText('Ready: Acme');
        for (const path of [
            '/workspaces/by_slug/acme',
            '/sessions',
            '/settings/public',
        ]) {
            await waitFor(() => expect(asked).toHaveBeenCalledWith(path));
        }
        await waitFor(() => expect(createSocket).toHaveBeenCalledOnce());
        await expect(asked).toHaveBeenCalledWith('/realtime/tickets');
    },
};
