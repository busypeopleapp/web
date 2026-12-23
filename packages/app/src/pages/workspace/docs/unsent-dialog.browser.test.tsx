import { act, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { UnsentDialog } from '@busypeople/app/pages/workspace/docs/unsent-dialog';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

let root: Root;
let host: HTMLElement;
let router: ReturnType<typeof createMemoryRouter>;
/** Says whether the page has changes not sent. */
let setUnsent: (unsent: boolean) => void;

/** A page with changes not sent, until told otherwise. */
function Page() {
    const [unsent, set] = useState(true);
    useEffect(() => {
        setUnsent = set;
    }, []);
    return <UnsentDialog unsent={unsent} />;
}

const dialog = () => document.body.querySelector('[role="alertdialog"]');
const path = () => router.state.location.pathname;

/** A link followed, somewhere in the app. */
const go = (to: string) =>
    act(async () => {
        await router.navigate(to);
    });

/** The dialog's button with this text, once it shows. */
const button = (text: string) =>
    vi.waitFor(() => {
        const found = [...(dialog()?.querySelectorAll('button') ?? [])].find(
            (b) => b.textContent === text,
        );
        if (!found) throw new Error(`no "${text}" button`);
        return found;
    });

beforeEach(async () => {
    router = createMemoryRouter(
        [
            { element: <Page />, path: '/docs/:id' },
            { element: <p>Chats</p>, path: '/chats' },
        ],
        { initialEntries: ['/docs/1'] },
    );
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
        root.render(<RouterProvider router={router} />);
        await Promise.resolve();
    });
});

afterEach(() => {
    act(() => root.unmount());
    host.remove();
});

describe('UnsentDialog', () => {
    it('asks before going elsewhere, and stays when told to', async () => {
        await go('/chats');
        await userEvent.click(await button('Stay on page'));
        await vi.waitFor(() => expect(dialog()).toBeNull());
        expect(path()).toBe('/docs/1');
        // Asked again the next time, another page being elsewhere too.
        await go('/docs/2');
        expect(await button('Leave')).toBeTruthy();
        expect(path()).toBe('/docs/1');
    });

    it('leaves when told to', async () => {
        await go('/chats');
        await userEvent.click(await button('Leave'));
        await vi.waitFor(() => expect(path()).toBe('/chats'));
        await vi.waitFor(() => expect(dialog()).toBeNull());
    });

    it('goes on by itself once the changes are sent', async () => {
        await go('/chats');
        await button('Leave');
        expect(path()).toBe('/docs/1');
        act(() => setUnsent(false));
        await vi.waitFor(() => expect(path()).toBe('/chats'));
    });

    it('asks nothing in the same page, nor with everything sent', async () => {
        await go('/docs/1?block=b1');
        expect(router.state.location.search).toBe('?block=b1');
        expect(dialog()).toBeNull();
        act(() => setUnsent(false));
        await go('/chats');
        expect(path()).toBe('/chats');
    });
});
