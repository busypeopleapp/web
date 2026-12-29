import type { IBotConsent } from '@busypeople/lib/chats/bot-consents';
import type { ICallBot } from '@busypeople/lib/chats/call-bots';
import { CallBots } from '@busypeople/ui/components/call-bots';
import { CallPanel } from '@busypeople/ui/components/call-panel';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

const NAMES: Record<string, string> = {
    ann: 'Ann Martin',
    joe: 'Joe Doe',
    me: 'Me',
    zoe: 'Zoe Park',
};

const bot = (b: Partial<ICallBot> = {}): ICallBot => ({
    id: 'b1',
    integration: 'i1',
    invited_at: '2027-01-11T09:00:00Z',
    invited_by: { name: 'Ann Martin', user: 'ann' },
    joined_at: '2027-01-11T09:00:04Z',
    name: 'Minutes',
    state: 'listening',
    user: 'u1',
    ...b,
});

const consent = (c: Partial<IBotConsent> = {}): IBotConsent => ({
    answer: null,
    bot: 'b1',
    heard: [{ external: false, user: 'ann' }],
    privacy_url: {
        locale: 'en_US',
        url: 'https://minutes.example.com/en/privacy',
    },
    progress: 'settled',
    reason: {
        locale: 'en_US',
        text: 'I write the minutes of this meeting and share them with its attendees.',
    },
    ...c,
});

const meta: Meta<typeof CallBots> = {
    args: {
        bots: [bot()],
        consents: [consent()],
        left: null,
        me: 'me',
        nameOf: (user) => NAMES[user] ?? 'Someone',
        onAnswer: fn(),
        onClearLeft: fn(),
    },
    component: CallBots,
    decorators: [
        // As in a call: the bots over its buttons.
        (Story) => (
            <CallPanel
                bots={<Story />}
                camera={false}
                chat="Design team"
                encryptedChat={false}
                local={null}
                microphone={false}
                people={[
                    {
                        avatar: <span>A</span>,
                        key: 'ann/tab',
                        name: 'Ann Martin',
                        speaking: false,
                        video: false,
                    },
                ]}
                problem={null}
                startedAt={new Date(Date.now() - 65_000).toISOString()}
                video={false}
                onLeave={fn()}
                onToggleCamera={fn()}
                onToggleMicrophone={fn()}
            />
        ),
    ],
    title: 'UI/CallBots',
};

export default meta;
type Story = StoryObj<typeof CallBots>;

/**
 * A bot joined: who invited it, why it's there, its privacy terms with
 * their domain. The call can still be left, and Escape answers nothing.
 */
export const Request: Story = {
    play: async ({ args, canvas }) => {
        const request = canvas.getByRole('group', {
            name: 'Do you let Minutes get your audio?',
        });
        await expect(canvas.getByText(/Invited by Ann Martin/)).toBeVisible();
        await expect(
            within(request).getByText(/^I write the minutes/),
        ).not.toHaveAttribute('lang');
        const link = within(request).getByRole('link', {
            name: 'Its privacy terms (minutes.example.com)',
        });
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(
            canvas.getByRole('button', { name: 'Leave' }),
        ).toBeEnabled();
        await expect(document.activeElement).toBe(document.body);
        // No tile, and not a person of the call.
        await expect(
            canvas.queryByRole('button', { name: 'Minutes' }),
        ).toBeNull();
        // Both answers look the same.
        const accept = within(request).getByRole('button', { name: 'Accept' });
        const refuse = within(request).getByRole('button', { name: 'Refuse' });
        await expect(accept.className).toBe(refuse.className);
        await userEvent.keyboard('{Escape}');
        await expect(args.onAnswer).not.toHaveBeenCalled();
        await userEvent.click(refuse);
        await expect(args.onAnswer).toHaveBeenCalledWith('b1', 'refused');
        await expect(args.onAnswer).toHaveBeenCalledTimes(1);
        // The keyboard stays there once the buttons are gone.
        await expect(
            canvas.getByRole('region', { name: 'Minutes' }),
        ).toHaveFocus();
    },
};

/** "Later" folds the request into a line, which opens it again. */
export const Later: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Later' }));
        await expect(canvas.queryByRole('group')).toBeNull();
        await expect(
            canvas.getByText(
                'Minutes waits for your answer. It does not get your audio.',
            ),
        ).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: 'Answer' }));
        await userEvent.click(canvas.getByRole('button', { name: 'Accept' }));
        await expect(args.onAnswer).toHaveBeenCalledWith('b1', 'accepted');
    },
};

/** A long reason, in another language: shortened, and marked as such. */
export const LongReason: Story = {
    args: {
        consents: [
            consent({
                reason: {
                    locale: 'fr_FR',
                    text: 'Je rédige le compte rendu de cette réunion. '.repeat(
                        11,
                    ),
                },
            }),
        ],
    },
    play: async ({ canvas }) => {
        const reason = canvas.getByText(/^Je rédige/);
        await expect(reason).toHaveAttribute('lang', 'fr-FR');
        await expect(reason).toHaveClass('line-clamp-3');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Read more' }),
        );
        await expect(reason).not.toHaveClass('line-clamp-3');
    },
};

/** An address that isn't `https` is never linked. */
export const UnsafeLink: Story = {
    args: {
        consents: [
            consent({
                privacy_url: { locale: 'en_US', url: 'javascript:alert(1)' },
            }),
        ],
    },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};

/** Accepted: said to everyone, and stopped at once. */
export const Accepted: Story = {
    args: {
        consents: [
            consent({
                answer: 'accepted',
                heard: [
                    { external: false, user: 'me' },
                    { external: false, user: 'ann' },
                    { external: true, user: 'joe' },
                ],
            }),
        ],
        onRemove: fn(),
    },
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByText(
                /It gets the audio of: you, Ann Martin, and Joe Doe/,
            ),
        ).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Stop sharing my audio' }),
        );
        await expect(args.onAnswer).toHaveBeenCalledWith('b1', 'refused');
    },
};

/** Refused: changed with the whole request in view. */
export const Refused: Story = {
    args: { consents: [consent({ answer: 'refused', heard: [] })] },
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByText(/It is in the call but hears nobody/),
        ).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Change my answer' }),
        );
        await expect(canvas.getByText(/^I write the minutes/)).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }));
        await expect(args.onAnswer).not.toHaveBeenCalled();
        await expect(
            canvas.getByText('Minutes does not get your audio.'),
        ).toBeVisible();
    },
};

/** Withdrawn, not confirmed yet. */
export const Stopping: Story = {
    args: { consents: [consent({ answer: 'refused', progress: 'stopping' })] },
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Stopping…')).toBeVisible();
    },
};

/** Confirmed: one's own name goes at once from those heard. */
export const Stopped: Story = {
    args: {
        consents: [
            consent({
                answer: 'refused',
                heard: [{ external: false, user: 'me' }],
                progress: 'stopped',
            }),
        ],
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('Confirmed: Minutes does not get your audio.'),
        ).toBeVisible();
        await expect(canvas.getByText(/hears nobody/)).toBeVisible();
    },
};

/** Neither way worked: said, with what to do. */
export const StopFailed: Story = {
    args: {
        consents: [consent({ answer: 'refused', progress: 'stop_failed' })],
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent(
            /Mute your microphone or leave the call/,
        );
    },
};

/** An acceptance that wasn't recorded: the bot still gets nothing. */
export const AcceptFailed: Story = {
    args: { consents: [consent({ progress: 'accept_failed' })] },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(/^Your answer could not be recorded/),
        ).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: 'Answer' }));
        await expect(
            canvas.getByRole('button', { name: 'Accept' }),
        ).toBeVisible();
    },
};

/** Only invited: nothing to answer yet, its invitation can be cancelled. */
export const Invited: Story = {
    args: {
        bots: [bot({ joined_at: null, state: 'invited' })],
        consents: [],
        onRemove: fn(),
    },
    play: async ({ args, canvas }) => {
        await expect(canvas.getByText(/Waiting for it to join/)).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', {
                name: 'Cancel the invitation of Minutes',
            }),
        );
        await expect(args.onRemove).toHaveBeenCalled();
    },
};

/** Its connection dropped: it hears nobody, and may come back. */
export const Disconnected: Story = {
    args: {
        bots: [bot({ state: 'disconnected' })],
        consents: [consent({ answer: 'accepted' })],
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByText(/It lost its connection/)).toBeVisible();
    },
};

/** It didn't join: who may invite it again does so from there. */
export const DidNotJoin: Story = {
    args: {
        bots: [],
        consents: [],
        left: { bot: bot(), reason: 'expired' },
        onInviteAgain: fn(),
    },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Invite again' }),
        );
        await expect(args.onInviteAgain).toHaveBeenCalledWith(bot());
    },
};

/** It refused before joining: said, and never invited again from there. */
export const LeftWhileInvited: Story = {
    args: {
        bots: [],
        consents: [],
        left: {
            bot: bot({ joined_at: null, state: 'invited' }),
            reason: 'left',
        },
        onInviteAgain: fn(),
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getAllByText('Minutes did not join the call.')[0],
        ).toHaveAttribute('aria-live', 'polite');
        await expect(canvas.queryByText(/left the call/)).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: 'Invite again' }),
        ).toBeNull();
    },
};

/** It joined, then left by itself. */
export const LeftAfterJoining: Story = {
    args: {
        bots: [],
        consents: [],
        left: { bot: bot(), reason: 'left' },
        onInviteAgain: fn(),
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getAllByText('Minutes left the call.')[0],
        ).toHaveAttribute('aria-live', 'polite');
        await expect(canvas.queryByText(/did not join/)).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: 'Invite again' }),
        ).toBeNull();
    },
};

/** Removed: said, politely, and it can be dismissed. */
export const Removed: Story = {
    args: { bots: [], consents: [], left: { bot: bot(), reason: 'removed' } },
    play: async ({ args, canvas }) => {
        const said = canvas.getAllByText('Minutes was removed from the call.');
        await expect(said[0]).toHaveAttribute('aria-live', 'polite');
        await userEvent.click(canvas.getByRole('button', { name: 'Dismiss' }));
        await expect(args.onClearLeft).toHaveBeenCalled();
    },
};

/** A call without a bot, or of an older server: nothing of all this. */
export const NoBot: Story = {
    args: { bots: [], consents: [] },
    play: async ({ canvas }) => {
        await expect(canvas.queryByText(/audio/)).toBeNull();
        await expect(canvas.queryByRole('group')).toBeNull();
    },
};
