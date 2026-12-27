import { storageKey } from '@busypeople/lib/storage/Storage';
import type {
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput as Member,
} from '@busypeople/server/client/api';
import { InviteBot } from '@busypeople/ui/components/invite-bot';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import StorageProvider from '@busypeople/ui/hooks/storage/provider';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

const MINUTES = '01a2b296-2ab5-777f-9890-61b12257ae01';
const COACH = '01a2b296-2ab5-777f-9890-61b12257ae02';

const bot = (user_id: string, name: string, can_join_calls = true) =>
    ({
        bot: {
            can_join_calls,
            handle: name.toLowerCase(),
            summary: `${name} writes a summary of your calls.`,
        },
        email: '',
        first_name: name,
        kind: 'bot',
        user_id,
    }) as unknown as Member;

const members = fn();

const meta: Meta<typeof InviteBot> = {
    args: { onInvite: fn(() => Promise.resolve(true)) },
    beforeEach: () => {
        members.mockReset().mockResolvedValue({
            data: { list: [bot(MINUTES, 'Minutes'), bot(COACH, 'Coach')] },
        });
        localStorage.removeItem(storageKey('calls.bot'));
        return () => localStorage.removeItem(storageKey('calls.bot'));
    },
    component: InviteBot,
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    ready: true,
                    workspaces: {
                        workspacesMembersGet: members,
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1' } as Workspace,
                    }}
                >
                    <StorageProvider>
                        <div style={{ height: 240, paddingTop: 180 }}>
                            <Story />
                        </div>
                    </StorageProvider>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/InviteBot',
};

export default meta;
type Story = StoryObj<typeof InviteBot>;

const main = (name: string) =>
    screen.findByRole('button', { name: `Invite ${name}` });
const openMenu = async () => {
    await userEvent.click(
        await screen.findByRole('button', { name: 'Choose the bot to invite' }),
    );
    return within(await screen.findByRole('menu'));
};

/**
 * The first bot, until another is chosen: that invites nobody, a click on
 * the button does. The choice is there the next time.
 */
export const Choose: Story = {
    play: async ({ args, mount }) => {
        await mount();
        await main('Minutes');
        // Asked for the bots that can join calls only.
        const asked = members.mock.lastCall as unknown[];
        await expect(asked.slice(10, 12)).toEqual(['bot', true]);

        const menu = await openMenu();
        await expect(
            menu.getByRole('menuitemradio', { name: 'Minutes' }),
        ).toBeChecked();
        await userEvent.click(
            menu.getByRole('menuitemradio', { name: 'Coach' }),
        );
        await main('Coach');
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        await expect(args.onInvite).not.toHaveBeenCalled();

        await mount();
        await userEvent.click(await main('Coach'));
        await expect(args.onInvite).toHaveBeenCalledOnce();
        await expect(args.onInvite).toHaveBeenCalledWith(COACH, 'Coach');
    },
};

/** Only one can join: the same button, its menu listing that one. */
export const OnlyOne: Story = {
    beforeEach: () => {
        members.mockResolvedValue({
            data: {
                // One that can't join calls: not offered (older servers).
                list: [bot(MINUTES, 'Minutes'), bot(COACH, 'Coach', false)],
            },
        });
    },
    play: async ({ args }) => {
        const menu = await openMenu();
        await expect(menu.getAllByRole('menuitemradio')).toHaveLength(1);
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        await userEvent.click(await main('Minutes'));
        await expect(args.onInvite).toHaveBeenCalledWith(MINUTES, 'Minutes');
    },
};

/** The one chosen can't join calls any more: the first one instead. */
export const ChoiceGone: Story = {
    beforeEach: () => {
        localStorage.setItem(
            storageKey('calls.bot'),
            JSON.stringify({ strValue: JSON.stringify('gone') }),
        );
    },
    play: async () => {
        await expect(await main('Minutes')).toBeEnabled();
    },
};

/** Being invited: not twice. */
export const Inviting: Story = {
    args: { onInvite: fn(() => new Promise<boolean>(() => undefined)) },
    play: async () => {
        const button = await main('Minutes');
        await userEvent.click(button);
        await waitFor(() => expect(button).toBeDisabled());
    },
};

/** The bots read, or not: no button. */
const expectNoButton = async () => {
    await waitFor(() => expect(members).toHaveBeenCalled());
    await Promise.allSettled(
        members.mock.results.map((r) => r.value as Promise<unknown>),
    );
    // Rendered with the answer.
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect(screen.queryByRole('button', { name: /^Invite/ })).toBeNull();
};

/** No bot can join calls (one can't): nothing to invite, no button. */
export const NoBot: Story = {
    beforeEach: () => {
        members.mockResolvedValue({
            data: { list: [bot(COACH, 'Coach', false)] },
        });
    },
    play: expectNoButton,
};

/** The bots couldn't be read: none known to be able to join, no button. */
export const Failed: Story = {
    beforeEach: () => {
        members.mockRejectedValue(new Error('down'));
    },
    play: expectNoButton,
};
