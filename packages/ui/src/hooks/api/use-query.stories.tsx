import { useState } from 'react';

import useAPIQuery from '@busypeople/ui/hooks/api/use-query';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';

const Harness = ({
    fetcher,
}: {
    fetcher: (page: number) => Promise<{ data: string }>;
}) => {
    const [page, setPage] = useState(0);
    const { data, error, loading } = useAPIQuery(
        () => fetcher(page),
        [fetcher, page],
    );

    return (
        <div>
            <span data-testid="data">{data ?? ''}</span>
            <span data-testid="error">{error?.message ?? ''}</span>
            <span data-testid="loading">{String(loading)}</span>
            <button type="button" onClick={() => setPage((p) => p + 1)}>
                Next
            </button>
        </div>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useAPIQuery',
};

export default meta;
type Story = StoryObj<typeof Harness>;

export const LoadsData: Story = {
    args: {
        fetcher: (page) => Promise.resolve({ data: `page ${page}` }),
    },
    play: async ({ canvas }) => {
        await waitFor(() => {
            expect(canvas.getByTestId('loading').textContent).toBe('false');
        });
        expect(canvas.getByTestId('data').textContent).toBe('page 0');
        expect(canvas.getByTestId('error').textContent).toBe('');
    },
};

export const ClearsErrorOnRefetch: Story = {
    args: {
        fetcher: (page) =>
            page === 0
                ? Promise.reject(new Error('page 0 failed'))
                : Promise.resolve({ data: `page ${page}` }),
    },
    play: async ({ canvas }) => {
        await waitFor(() => {
            expect(canvas.getByTestId('error').textContent).toBe(
                'page 0 failed',
            );
        });

        await userEvent.click(canvas.getByRole('button', { name: 'Next' }));

        await waitFor(() => {
            expect(canvas.getByTestId('data').textContent).toBe('page 1');
        });
        expect(canvas.getByTestId('error').textContent).toBe('');
    },
};
