import { ChatAddMenu } from '@busypeople/ui/components/chat-add-menu';
import WorkspaceContext from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChartBar } from 'lucide-react';
import { expect, fn, userEvent, within } from 'storybook/test';

const meta: Meta<typeof ChatAddMenu> = {
    args: { items: [{ icon: ChartBar, label: 'Poll', onSelect: fn() }] },
    component: ChatAddMenu,
    title: 'UI/ChatAddMenu',
};

export default meta;
type Story = StoryObj<typeof ChatAddMenu>;

/** "+" opens the menu; an item runs its action. */
export const Items: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Add to the message' }),
        );
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await body.findByRole('menuitem', { name: 'Poll' }),
        );
        await expect(args.items[0].onSelect).toHaveBeenCalled();
    },
};

/** Nothing to add: no "+". */
export const Empty: Story = {
    args: { items: [] },
    play: async ({ canvas }) => {
        await expect(
            canvas.queryByRole('button', { name: 'Add to the message' }),
        ).toBeNull();
    },
};

/** A read-only workspace: nothing is added, no "+". */
export const ReadOnlyWorkspace: Story = {
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{ ready: true, state: 'read_only' }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            canvas.queryByRole('button', { name: 'Add to the message' }),
        ).toBeNull();
    },
};
