import * as React from 'react';

import type { HTTPAdapter } from '@busypeople/lib/http/logged-axios';
import AsyncMemoryStorage from '@busypeople/lib/storage/AsyncMemoryStorage';
import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import { storageKey } from '@busypeople/lib/storage/Storage';
import { Toaster } from '@busypeople/ui/components/sonner';
import { BusypeopleProvider } from '@busypeople/ui/hooks';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAsyncStorage from '@busypeople/ui/hooks/async-storage/use';
import useBPIsReady from '@busypeople/ui/hooks/bp/use-is-ready';
import useStorage from '@busypeople/ui/hooks/storage/use';
import { useTheme } from '@busypeople/ui/hooks/theme/use';
import TransportContext, {
    type ITransport,
} from '@busypeople/ui/hooks/transport/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { toast } from 'sonner';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const API = 'https://api.example.test';
const KEY = 'stories-busypeople-provider';
/** `KEY` as the stores have it. */
const STORED = storageKey(KEY);
const READ_ONLY = 'This workspace is read-only';

/** What the made-up server answers, by path; the user's change refused. */
const adapter: HTTPAdapter = (config) => {
    const { pathname } = new URL(config.url ?? '/', API);
    if (pathname === '/users/me') {
        const response = {
            config,
            data: { message: READ_ONLY, type: 'WorkspaceReadOnly' },
            headers: {},
            status: 403,
            statusText: 'Forbidden',
        };
        return Promise.reject(
            Object.assign(new Error('refused'), {
                config,
                isAxiosError: true,
                response,
            }),
        );
    }
    const answers: Record<string, unknown> = {
        '/settings/public': {
            list: [],
            mailing_enabled: false,
            pdf_enabled: false,
            realtime_enabled: false,
        },
        '/workspaces/by_slug/acme': { id: 'w1', name: 'Acme', slug: 'acme' },
    };
    return Promise.resolve({
        config,
        data: answers[pathname] ?? {},
        headers: {},
        status: 200,
        statusText: '',
    });
};

/** Keeps a value in each storage, shows the theme, sends a refused change. */
function Probe() {
    const ready = useBPIsReady();
    const storage = useStorage();
    const asyncStorage = useAsyncStorage();
    const { theme } = useTheme();
    const { users } = useAPI();
    if (!ready) return <p>Loading</p>;
    return (
        <div>
            <p>Theme: {theme}</p>
            <button
                type="button"
                onClick={() => {
                    storage.set(KEY, 'kept', null);
                    void asyncStorage.set(KEY, 'kept', null);
                }}
            >
                Keep
            </button>
            <button
                type="button"
                onClick={() =>
                    void users.usersMePatch({}).catch(() => undefined)
                }
            >
                Change
            </button>
        </div>
    );
}

const storer = new MemoryStorage();
const asyncStorer = new AsyncMemoryStorage();
const setTheme = fn();
const showError = fn();

/** The tree on `transport`, with `props` for `BusypeopleProvider`. */
function render(
    transport: ITransport,
    props: Partial<React.ComponentProps<typeof BusypeopleProvider>> = {},
) {
    return (
        <TransportContext.Provider value={transport}>
            <BusypeopleProvider
                host={{ kind: 'workspace', slug: 'acme' }}
                serverURL={API}
                {...props}
            >
                <Probe />
                <Toaster />
            </BusypeopleProvider>
        </TransportContext.Provider>
    );
}

const meta: Meta = {
    beforeEach: () => {
        localStorage.removeItem(STORED);
        showError.mockClear();
        // Toasts outlive their stories: a former one isn't this one's.
        toast.dismiss();
        const dark = document.documentElement.classList.contains('dark');
        return () => {
            localStorage.removeItem(STORED);
            document.documentElement.classList.toggle('dark', dark);
        };
    },
    title: 'Hooks/BusypeopleProvider',
};

export default meta;
type Story = StoryObj;

/**
 * By default, the browser's: local storage, the theme of a
 * `ThemeProvider` (on the page's `dark` class), errors in a toast.
 */
export const TheBrowserByDefault: Story = {
    play: async ({ canvas }) => {
        await canvas.findByText('Theme: system');
        await userEvent.click(canvas.getByRole('button', { name: 'Keep' }));
        await expect(localStorage.getItem(STORED)).not.toBeNull();
        await expect(storer.exists(STORED)).toBe(false);

        await userEvent.click(canvas.getByRole('button', { name: 'Change' }));
        await within(document.body).findByText(READ_ONLY);
    },
    render: () => render({ adapter }),
};

/**
 * The platform's: its storers, its theme (no `ThemeProvider`: the page's
 * `dark` class is left alone), its way to show errors (no toast).
 */
export const ThePlatformGivesItsOwn: Story = {
    play: async ({ canvas }) => {
        const dark = document.documentElement.classList.contains('dark');
        await canvas.findByText('Theme: dark');
        await waitFor(() =>
            expect(
                within(document.body).queryByText(READ_ONLY),
            ).not.toBeInTheDocument(),
        );
        await expect(document.documentElement.classList.contains('dark')).toBe(
            dark,
        );

        await userEvent.click(canvas.getByRole('button', { name: 'Keep' }));
        await expect(storer.exists(STORED)).toBe(true);
        await waitFor(async () =>
            expect(await asyncStorer.get(STORED)).toBeDefined(),
        );
        await expect(localStorage.getItem(STORED)).toBeNull();

        await userEvent.click(canvas.getByRole('button', { name: 'Change' }));
        await waitFor(() => expect(showError).toHaveBeenCalledWith(READ_ONLY));
        await expect(
            within(document.body).queryByText(READ_ONLY),
        ).not.toBeInTheDocument();
    },
    render: () =>
        render(
            { adapter, showError },
            {
                asyncStorer,
                storer,
                theme: { setTheme, theme: 'dark' },
            },
        ),
};
