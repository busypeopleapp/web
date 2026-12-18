import { useMediaQuery } from '@busypeople/ui/hooks/use-media-query';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

/** Says whether the window matches the query. */
function Harness({ query }: { query: string }) {
    const matches = useMediaQuery(query);
    return <output aria-label="Matches">{matches ? 'yes' : 'no'}</output>;
}

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useMediaQuery',
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Every window is at least 1 px wide. */
export const Matches: Story = {
    args: { query: '(min-width: 1px)' },
    play: async ({ canvas }) => {
        await expect(canvas.getByLabelText('Matches')).toHaveTextContent('yes');
    },
};

/** No window is that wide. */
export const DoesNotMatch: Story = {
    args: { query: '(min-width: 100000px)' },
    play: async ({ canvas }) => {
        await expect(canvas.getByLabelText('Matches')).toHaveTextContent('no');
    },
};
