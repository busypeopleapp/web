import { useMemo, useRef } from 'react';

import useAPIQueryAll from '@busypeople/ui/hooks/api/use-query-all';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

interface IItem {
    id: number;
}

/**
 * A server holding `total` items: each range answered `206` with its
 * `Content-Range` (`items=0-49/100`), a range starting at or past the total
 * refused (`416`), as the API does.
 */
const serve = (total: number) => (range: string) => {
    const [start = 0, end = 0] = range
        .replace('items=', '')
        .split('-')
        .map(Number);
    if (start >= total && total > 0) {
        return Promise.reject(new Error('Range not satisfiable'));
    }
    const last = Math.min(end, total - 1);
    const list = Array.from(
        { length: Math.max(0, last - start + 1) },
        (_, i): IItem => ({ id: start + i }),
    );
    return Promise.resolve({
        data: { list },
        headers: {
            'content-range': list.length
                ? `items=${start}-${last}/${total}`
                : `items */${total}`,
        },
        status: 206,
    });
};

const Harness = ({ total }: { total: number }) => {
    const ranges = useRef<string[]>([]);
    const fetcher = useMemo(() => {
        const answer = serve(total);
        return (range: string) => {
            ranges.current.push(range);
            return answer(range);
        };
    }, [total]);
    const { error, items, loading } = useAPIQueryAll(fetcher, [fetcher]);

    return (
        <div>
            <span data-testid="loading">{String(loading)}</span>
            <span data-testid="count">{items.length}</span>
            <span data-testid="error">{error?.message ?? ''}</span>
            {!loading && (
                <span data-testid="ranges">{ranges.current.join(' ')}</span>
            )}
        </div>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useAPIQueryAll',
};

export default meta;
type Story = StoryObj<typeof Harness>;

const settled = async (canvas: {
    getByTestId: (id: string) => HTMLElement;
}) => {
    await waitFor(() =>
        expect(canvas.getByTestId('loading').textContent).toBe('false'),
    );
    await expect(canvas.getByTestId('error').textContent).toBe('');
};

/**
 * Exactly two full pages (100 items, 50 a page): two requests, none past
 * the last item (the server would refuse it).
 */
export const TwoFullPages: Story = {
    args: { total: 100 },
    play: async ({ canvas }) => {
        await settled(canvas);
        await expect(canvas.getByTestId('count').textContent).toBe('100');
        await expect(canvas.getByTestId('ranges').textContent).toBe(
            'items=0-49 items=50-99',
        );
    },
};

/** One full page (50 items): one request. */
export const OneFullPage: Story = {
    args: { total: 50 },
    play: async ({ canvas }) => {
        await settled(canvas);
        await expect(canvas.getByTestId('count').textContent).toBe('50');
        await expect(canvas.getByTestId('ranges').textContent).toBe(
            'items=0-49',
        );
    },
};

/** Nothing (a total of 0): one request, no item. */
export const Empty: Story = {
    args: { total: 0 },
    play: async ({ canvas }) => {
        await settled(canvas);
        await expect(canvas.getByTestId('count').textContent).toBe('0');
        await expect(canvas.getByTestId('ranges').textContent).toBe(
            'items=0-49',
        );
    },
};

/** A short last page (120 items): three requests. */
export const ShortLastPage: Story = {
    args: { total: 120 },
    play: async ({ canvas }) => {
        await settled(canvas);
        await expect(canvas.getByTestId('count').textContent).toBe('120');
        await expect(canvas.getByTestId('ranges').textContent).toBe(
            'items=0-49 items=50-99 items=100-149',
        );
    },
};
