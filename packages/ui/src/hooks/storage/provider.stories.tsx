import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import { storageKey } from '@busypeople/lib/storage/Storage';
import StorageProvider from '@busypeople/ui/hooks/storage/provider';
import useStorage from '@busypeople/ui/hooks/storage/use';
import useStorageScope from '@busypeople/ui/hooks/storage/use-scope';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';

/** The page's storage, shared by the trees (one origin). */
const page = new MemoryStorage();

/** A tree's view of the storage: writes its own, reads what it sees. */
function Tree({ name }: { name: string }) {
    const store = useStorage();
    const scope = useStorageScope();
    return (
        <section aria-label={name}>
            <button
                type="button"
                onClick={() => {
                    store.set('authToken', `token of ${name}`, null);
                    store.set('ui-theme', `theme of ${name}`, null);
                }}
            >
                Write {name}
            </button>
            <button
                type="button"
                onClick={(e) => {
                    const seen = e.currentTarget.nextElementSibling!;
                    seen.textContent = [
                        store.get<string>('authToken') ?? 'no token',
                        store.get<string>('ui-theme') ?? 'no theme',
                        scope ?? 'no scope',
                    ].join(' | ');
                }}
            >
                Read {name}
            </button>
            <output aria-label={`${name} sees`} />
        </section>
    );
}

const meta: Meta = {
    beforeEach: () => page.clear(),
    title: 'Hooks/StorageProvider',
};

export default meta;
type Story = StoryObj;

/**
 * Two workspaces' trees on one origin (the desktop app), each with its
 * scope: a key one writes is not the other's; the device's preferences
 * (the theme) are shared.
 */
export const ScopedTreesKeepTheirKeys: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Write w1' }));
        await userEvent.click(canvas.getByRole('button', { name: 'Read w2' }));
        await expect(
            canvas.getByRole('status', { name: 'w2 sees' }),
        ).toHaveTextContent('no token | theme of w1 | w2');
        await userEvent.click(canvas.getByRole('button', { name: 'Read w1' }));
        await expect(
            canvas.getByRole('status', { name: 'w1 sees' }),
        ).toHaveTextContent('token of w1 | theme of w1 | w1');
        // Kept under the scope in the page's storage, the theme as it is.
        await expect(page.exists(`w1:${storageKey('authToken')}`)).toBe(true);
        await expect(page.exists(storageKey('authToken'))).toBe(false);
        await expect(page.exists(storageKey('ui-theme'))).toBe(true);
    },
    render: () => (
        <>
            <StorageProvider scope="w1" storer={page}>
                <Tree name="w1" />
            </StorageProvider>
            <StorageProvider scope="w2" storer={page}>
                <Tree name="w2" />
            </StorageProvider>
        </>
    ),
};

/** No scope (a browser tab): the keys as they are. */
export const UnscopedKeysAsToday: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Write tab' }),
        );
        await expect(page.exists(storageKey('authToken'))).toBe(true);
        await expect(page.exists(storageKey('ui-theme'))).toBe(true);
        await userEvent.click(canvas.getByRole('button', { name: 'Read tab' }));
        await expect(
            canvas.getByRole('status', { name: 'tab sees' }),
        ).toHaveTextContent('token of tab | theme of tab | no scope');
    },
    render: () => (
        <StorageProvider storer={page}>
            <Tree name="tab" />
        </StorageProvider>
    ),
};
