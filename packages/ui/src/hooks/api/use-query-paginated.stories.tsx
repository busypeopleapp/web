import { useMemo, useState } from 'react';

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
