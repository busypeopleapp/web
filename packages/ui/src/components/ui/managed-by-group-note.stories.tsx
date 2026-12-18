import { ManagedByGroupNote } from '@busypeople/ui/components/managed-by-group-note';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

const meta: Meta<typeof ManagedByGroupNote> = {
    args: { group: 'Clients', href: '/project-groups/clients/labels' },
    component: ManagedByGroupNote,
    title: 'UI/ManagedByGroupNote',
};

export default meta;
type Story = StoryObj<typeof ManagedByGroupNote>;

/** The group's name links to its labels. */
export const Linked: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvasElement).toHaveTextContent(
            'Managed by the groupClients',
        );
        await expect(
            canvas.getByRole('link', { name: 'Clients' }),
        ).toHaveAttribute('href', '/project-groups/clients/labels');
    },
};

/** A group the user can't open: its name, no link. */
export const Unlinked: Story = {
    args: { href: undefined },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Clients')).toBeVisible();
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};
