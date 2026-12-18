import * as React from 'react';

import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import Storage from '@busypeople/lib/storage/Storage';
import { STORAGE_KEY } from '@busypeople/ui/hooks/header/context';
import HeaderProvider from '@busypeople/ui/hooks/header/provider';
import useHeader from '@busypeople/ui/hooks/header/use';
import StorageContext from '@busypeople/ui/hooks/storage/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';

/** One page's header: its state, and its button switching it. */
const Page = ({ name }: { name: string }) => {
    const { compact, setCompact } = useHeader();
    return (
        <div>
            <span data-testid={name}>{compact ? 'compact' : 'full'}</span>
            <button type="button" onClick={() => setCompact(!compact)}>
                {`Switch ${name}`}
            </button>
        </div>
    );
};

/** Two pages under one provider, kept in `store`. */
const Harness = ({ store }: { store: Storage }) => (
    <StorageContext.Provider value={store}>
        <HeaderProvider>
            <Page name="first" />
            <Page name="second" />
        </HeaderProvider>
    </StorageContext.Provider>
);

const meta: Meta<typeof Harness> = {
    args: { store: new Storage(new MemoryStorage()) },
    component: Harness,
    title: 'Hooks/useHeader',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** Full at first; compacted on one page, every page follows, and back. */
export const SameOnEveryPage: Story = {
    args: { store: new Storage(new MemoryStorage()) },
    play: async ({ args, canvas }) => {
        await expect(canvas.getByTestId('first')).toHaveTextContent('full');
        await expect(canvas.getByTestId('second')).toHaveTextContent('full');

        await userEvent.click(
            canvas.getByRole('button', { name: 'Switch first' }),
        );
        await expect(canvas.getByTestId('first')).toHaveTextContent('compact');
        await expect(canvas.getByTestId('second')).toHaveTextContent('compact');
        await expect(args.store.get(STORAGE_KEY)).toBe('compact');

        await userEvent.click(
            canvas.getByRole('button', { name: 'Switch second' }),
        );
        await expect(canvas.getByTestId('first')).toHaveTextContent('full');
        await expect(args.store.get(STORAGE_KEY)).toBeUndefined();
    },
};

/** The choice kept on this device comes back. */
export const Kept: Story = {
    args: {
        store: (() => {
            const store = new Storage(new MemoryStorage());
            store.set(STORAGE_KEY, 'compact', null);
            return store;
        })(),
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('first')).toHaveTextContent('compact');
        await expect(canvas.getByTestId('second')).toHaveTextContent('compact');
    },
};

/** Without a provider: the full header. */
export const NoProvider: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('alone')).toHaveTextContent('full');
    },
    render: () => <Page name="alone" />,
};
