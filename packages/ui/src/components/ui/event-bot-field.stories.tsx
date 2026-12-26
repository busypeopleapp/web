import type { WorkspacesWorkspaceMemberOutput as Member } from '@busypeople/server/client/api';
import { EventBotField } from '@busypeople/ui/components/event-bot-field';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent } from 'storybook/test';

const minutes = {
    email: '',
    first_name: 'Minutes',
    kind: 'bot',
    user_id: 'bot1',
} as unknown as Member;

const meta: Meta<typeof EventBotField> = {
    args: { bots: [minutes], chosen: false, hasCall: true, onPick: fn() },
    component: EventBotField,
    title: 'UI/EventBotField',
};

export default meta;
type Story = StoryObj<typeof EventBotField>;

/** An event with a call: a bot is picked from those that can join it. */
export const Offered: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('combobox', { name: 'Add a bot to the call' }),
        );
        await userEvent.click(
            await screen.findByRole('option', { name: 'Minutes' }),
        );
        await expect(args.onPick).toHaveBeenCalledWith('bot1');
    },
};

/** One is there already: no second one, and when it comes. */
export const Chosen: Story = {
    args: { chosen: true },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('combobox')).toBeNull();
        await expect(
            canvas.getByText(/^The bot is invited each time the call starts/),
        ).toBeVisible();
    },
};

/** An event without a call: the bot does nothing, said. */
export const NoCall: Story = {
    args: { chosen: true, hasCall: false },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(
                /^This event has no call: the bot will do nothing/,
            ),
        ).toBeVisible();
    },
};

/** Without a call, or without a bot that joins them: nothing to add. */
export const NothingToAdd: Story = {
    args: { bots: [] },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('combobox')).toBeNull();
    },
};
