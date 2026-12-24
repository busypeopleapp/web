import { useMemo, useRef, useState } from 'react';

import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

interface IItem {
    id: number;
}

const PAGE_SIZE = 3;

const Harness = ({
    fetcher,
}: {
    fetcher: (range: string) => Promise<{
        data: { list: IItem[] };
        headers?: Record<string, string>;
        status: number;
    }>;
}) => {
    const [callCount, setCallCount] = useState(0);

    const wrappedFetcher = useMemo(() => {
        return (range: string) => {
            setCallCount((c) => c + 1);
            return fetcher(range);
        };
    }, [fetcher]);

    const { done, error, items, loading, sentinelRef, total } =
        useAPIQueryPaginated(wrappedFetcher, PAGE_SIZE, [wrappedFetcher]);

    return (
        <div data-testid="harness">
            <span data-testid="count">{items.length}</span>
            <span data-testid="done">{String(done)}</span>
            <span data-testid="loading">{String(loading)}</span>
            <span data-testid="error">{error?.message ?? ''}</span>
            <span data-testid="call-count">{callCount}</span>
            <span data-testid="total">{total ?? ''}</span>
            <ul data-testid="items">
                {items.map((item) => (
                    <li key={item.id}>{item.id}</li>
                ))}
            </ul>
            {!done && <div className={cn('h-1')} ref={sentinelRef} />}
        </div>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useAPIQueryPaginated',
};

export default meta;
type Story = StoryObj<typeof Harness>;

export const StopsOnStatus200: Story = {
    play: async function ({ canvas }) {
        await waitFor(() => {
            expect(canvas.getByTestId('done').textContent).toBe('true');
        });

        await waitFor(() => {
            expect(canvas.getByTestId('loading').textContent).toBe('false');
        });

        expect(canvas.getByTestId('count').textContent).toBe('3');
        expect(canvas.getByTestId('call-count').textContent).toBe('1');
        expect(canvas.getByTestId('error').textContent).toBe('');
        // Complete: all of them are here.
        expect(canvas.getByTestId('total').textContent).toBe('3');
    },
    render: () => {
        const fetcher = () =>
            Promise.resolve({
                data: {
                    list: [{ id: 1 }, { id: 2 }, { id: 3 }] as IItem[],
                },
                status: 200,
            });
        return <Harness fetcher={fetcher} />;
    },
};

/** The total from `Content-Range`, known from the first page on. */
export const ReadsTotalFromContentRange: Story = {
    play: async function ({ canvas }) {
        await waitFor(() => {
            expect(canvas.getByTestId('total').textContent).toBe('7');
        });
        expect(canvas.getByTestId('count').textContent).toBe('3');
    },
    render: () => {
        // Only the first page: the sentinel isn't reached in a tall frame.
        const fetcher = (range: string) =>
            Promise.resolve({
                data: {
                    list: range.startsWith('items=0-')
                        ? ([{ id: 1 }, { id: 2 }, { id: 3 }] as IItem[])
                        : [],
                },
                headers: { 'content-range': `${range}/7` },
                status: 206,
            });
        return <Harness fetcher={fetcher} />;
    },
};

export const StopsOnPartialPage: Story = {
    play: async function ({ canvas }) {
        await waitFor(() => {
            expect(canvas.getByTestId('done').textContent).toBe('true');
        });

        expect(canvas.getByTestId('count').textContent).toBe('1');
        expect(canvas.getByTestId('call-count').textContent).toBe('1');
    },
    render: () => {
        const fetcher = () =>
            Promise.resolve({
                data: {
                    list: [{ id: 1 }] as IItem[],
                },
                status: 206,
            });
        return <Harness fetcher={fetcher} />;
    },
};

export const StopsOnError: Story = {
    play: async function ({ canvas }) {
        await waitFor(() => {
            expect(canvas.getByTestId('done').textContent).toBe('true');
        });

        await waitFor(() => {
            expect(canvas.getByTestId('loading').textContent).toBe('false');
        });

        expect(canvas.getByTestId('error').textContent).toBe(
            'Range not satisfiable',
        );
        expect(canvas.getByTestId('count').textContent).toBe('0');
        expect(canvas.getByTestId('call-count').textContent).toBe('1');
    },
    render: () => {
        const fetcher = () =>
            Promise.reject(new Error('Range not satisfiable'));
        return <Harness fetcher={fetcher} />;
    },
};

/**
 * A full first page that is also the last (`items=0-2/3`): done, no range
 * past it asked for (the server refuses it with a `416`).
 */
export const StopsAtTotalOnAFullPage: Story = {
    play: async function ({ canvas }) {
        await waitFor(() => {
            expect(canvas.getByTestId('done').textContent).toBe('true');
        });
        expect(canvas.getByTestId('count').textContent).toBe('3');
        expect(canvas.getByTestId('call-count').textContent).toBe('1');
        expect(canvas.getByTestId('error').textContent).toBe('');
        expect(canvas.getByTestId('total').textContent).toBe('3');
    },
    render: () => {
        const fetcher = (range: string) =>
            range.startsWith('items=0-')
                ? Promise.resolve({
                      data: {
                          list: [{ id: 1 }, { id: 2 }, { id: 3 }] as IItem[],
                      },
                      headers: { 'content-range': 'items=0-2/3' },
                      status: 206,
                  })
                : Promise.reject(new Error('Range not satisfiable'));
        return <Harness fetcher={fetcher} />;
    },
};

/** Six items, two pages; item 0 comes first once added, on `refresh()`. */
const RefreshHarness = () => {
    const [search, setSearch] = useState('');
    const addedRef = useRef(false);
    const [calls] = useState<string[]>([]);
    const { items, refresh, resetKey, sentinelRef } = useAPIQueryPaginated(
        async (range) => {
            calls.push(`${search}${range}`);
            // The first search answers after the one that replaces it.
            await new Promise((done) =>
                setTimeout(done, search === 'slow' ? 300 : 20),
            );
            const all = [
                ...(addedRef.current ? [0] : []),
                ...[1, 2, 3, 4, 5, 6],
            ].map((id) => ({ id: search ? `${search}-${id}` : id }));
            const [from, to] = range.slice('items='.length).split('-');
            const list = all.slice(Number(from), Number(to) + 1);
            const end = Number(from) + list.length - 1;
            return {
                data: { list },
                headers: {
                    'content-range': `items=${from}-${end}/${all.length}`,
                },
                status: 206,
            };
        },
        PAGE_SIZE,
        [search],
    );
    return (
        <div>
            <span data-testid="items">{items.map((i) => i.id).join(' ')}</span>
            <span data-testid="reset-key">{resetKey}</span>
            <span data-testid="calls">{calls.join(' ')}</span>
            <button
                type="button"
                onClick={() => {
                    addedRef.current = true;
                    refresh();
                    // Asked again meanwhile: done once more, after it.
                    refresh();
                }}
            >
                Refresh
            </button>
            <button type="button" onClick={() => setSearch('slow')}>
                Slow
            </button>
            <button type="button" onClick={() => setSearch('fast')}>
                Fast
            </button>
            <div className={cn('h-1')} ref={sentinelRef} />
        </div>
    );
};

/** Every loaded page read again, in place: no reset. */
export const RefreshesInPlace: Story = {
    play: async function ({ canvas, userEvent }) {
        const items = canvas.getByTestId('items');
        await waitFor(() => expect(items.textContent).toBe('1 2 3 4 5 6'));
        const resetKey = canvas.getByTestId('reset-key').textContent;
        await userEvent.click(canvas.getByRole('button', { name: 'Refresh' }));
        await waitFor(() => expect(items.textContent).toBe('0 1 2 3 4 5 6'));
        expect(canvas.getByTestId('reset-key').textContent).toBe(resetKey);
    },
    render: () => <RefreshHarness />,
};

/** Dependencies changed while a page loads: only the last ones count. */
export const DropsTheAnswerToFormerDeps: Story = {
    play: async function ({ canvas, userEvent }) {
        const items = canvas.getByTestId('items');
        await waitFor(() => expect(items.textContent).toBe('1 2 3 4 5 6'));
        await userEvent.click(canvas.getByRole('button', { name: 'Slow' }));
        await userEvent.click(canvas.getByRole('button', { name: 'Fast' }));
        const fast = [1, 2, 3, 4, 5, 6].map((id) => `fast-${id}`).join(' ');
        await waitFor(() => expect(items.textContent).toBe(fast));
        // The slow answer is in by then.
        await new Promise((done) => setTimeout(done, 400));
        expect(items.textContent).toBe(fast);
    },
    render: () => <RefreshHarness />,
};
