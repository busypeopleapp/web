import * as React from 'react';

import { Pagination } from '@busypeople/ui/components/pagination';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';

/** The pagination, going where it is told. */
function Harness({ count, page: first }: { count: number; page: number }) {
    const [page, setPage] = React.useState(first);
    return <Pagination count={count} page={page} onPageChange={setPage} />;
}

const meta: Meta<typeof Harness> = {
    args: { count: 10, page: 1 },
    component: Harness,
    title: 'UI/Pagination',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** Previous, next and the numbers; previous and next stop at the ends. */
export const Moves: Story = {
    play: async ({ canvas }) => {
        const button = (name: string) => canvas.getByRole('button', { name });
        const isCurrent = (name: string) =>
            expect(button(name)).toHaveAttribute('aria-current', 'page');
        await isCurrent('Page 1');
        await expect(button('Previous page')).toBeDisabled();
        await userEvent.click(button('Next page'));
        await isCurrent('Page 2');
        await expect(button('Page 1')).not.toHaveAttribute('aria-current');
        await userEvent.click(button('Page 10'));
        await isCurrent('Page 10');
        await expect(button('Next page')).toBeDisabled();
        // Those between are left out.
        await expect(
            canvas.queryByRole('button', { name: 'Page 5' }),
        ).toBeNull();
        await userEvent.click(button('Previous page'));
        await isCurrent('Page 9');
    },
};

/** In the middle of many pages. */
export const Middle: Story = { args: { count: 40, page: 20 } };

/** One page: nothing to choose. */
export const SinglePage: Story = {
    args: { count: 1 },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('navigation')).toBeNull();
    },
};
