import * as React from 'react';

import type { IMessagePermissions } from '@busypeople/lib/chats/messages';
import type { IEmoji } from '@busypeople/lib/emoji/catalog';
import type {
    ChatsMessageOutput as Message,
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import {
    ChatMessage,
    ChatPendingMessage,
    ChatSystemMessage,
    ChatTypingIndicator,
} from '@busypeople/ui/components/chat-message';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import EmojiContext from '@busypeople/ui/hooks/emoji/context';
import emojiDefault from '@busypeople/ui/hooks/emoji/default';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import settingsDefault from '@busypeople/ui/hooks/workspace-settings/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

// A workspace of its own: the member cache is shared between stories.
const WORKSPACE = 'chat-message-stories';
const ME = '0190a0e0-0000-7000-8000-0000000000e0';
const ANN = '0190a0e0-0000-7000-8000-0000000000a0';
const BOB = '0190a0e0-0000-7000-8000-0000000000b0';
const BOT = '0190a0e0-0000-7000-8000-0000000000b1';
const WAIT = { timeout: 3000 };

/** A custom emoji drawn from a URL (a file needs the API). */
const OPEN_DAY: IEmoji = {
    group: 'custom',
    id: 'custom:open_day',
    label: 'open_day',
    order: 0,
    shortcodes: ['open_day'],
    tags: [],
    url:
        'data:image/svg+xml,' +
        encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="green"/></svg>',
        ),
};

const people: Record<string, Partial<WorkspacesWorkspaceMemberOutput>> = {
    [ANN]: { first_name: 'Ann', last_name: 'Lee' },
    [BOB]: { first_name: 'Bob', last_name: 'Day' },
    [BOT]: {
        bot: { handle: 'memo', integration: 'integration-1' },
        first_name: 'Memo',
        kind: 'bot',
    } as Partial<WorkspacesWorkspaceMemberOutput>,
    [ME]: { first_name: 'Me', last_name: 'Myself' },
};

const withMembers = (Story: React.ComponentType) => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            workspaces: {
                workspacesMembersBatchGet: (_w: string, ids: string[] = []) =>
                    Promise.resolve({
                        data: {
                            list: ids.map((id) => ({
                                email: `${id}@example.com`,
                                is_admin: false,
                                since: '2026-01-01T00:00:00Z',
                                user_id: id,
                                ...people[id],
                            })),
                        },
                    }),
            } as unknown as WorkspacesApi,
        }}
    >
        <WorkspaceContext.Provider
            value={{
                ready: true,
                workspace: { id: WORKSPACE } as Workspace,
            }}
        >
            <div style={{ paddingTop: 24 }}>
                <Story />
            </div>
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const can = (c: Partial<IMessagePermissions> = {}): IMessagePermissions => ({
    act: false,
    addOption: false,
    closePoll: false,
    delete: false,
    edit: false,
    history: false,
    pin: false,
    quote: false,
    react: false,
    thread: false,
    vote: false,
    ...c,
});

const message = (m: Partial<Message> = {}): Message => ({
    author: ANN,
    body: 'Hello',
    chat: 'c',
    created_at: '2026-06-01T12:00:00Z',
    id: 'm1',
    kind: 'text',
    seq: 1,
    via_app: null,
    ...m,
});

const meta: Meta<typeof ChatMessage> = {
    args: {
        can: can({ delete: false, edit: false, history: false }),
        editing: false,
        everyone: true,
        header: true,
        maxLength: 4000,
        me: ME,
        message: message(),
        onDelete: fn(() => Promise.resolve()),
        onEdit: fn(() => Promise.resolve()),
        onEditingChange: fn(),
        onHistory: fn(),
    },
    component: ChatMessage,
    decorators: [withMembers],
    title: 'UI/ChatMessage',
};

export default meta;
type Story = StoryObj<typeof ChatMessage>;

/** The start of a group shows the author's name and the time. */
export const WithHeader: Story = {
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('Ann Lee', {}, WAIT),
        ).toBeVisible();
        await expect(canvas.getByText('Hello')).toBeVisible();
    },
};

/** Written with an AI app, as Ann: the app's mark beside her name. */
export const WithApp: Story = {
    args: {
        message: message({
            via_app: { id: 'c1', logo_uri: null, name: 'Claude' },
        }),
    },
    decorators: [
        (Story: React.ComponentType) => (
            <WorkspaceSettingsContext.Provider
                value={{ ...settingsDefault, ready: true, showAIContent: true }}
            >
                <Story />
            </WorkspaceSettingsContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('Ann Lee', {}, WAIT),
        ).toBeVisible();
        await expect(
            canvas.getByRole('img', { name: 'Written with Claude' }),
        ).toBeVisible();
    },
};

/** In a group, the author's name doesn't repeat. */
export const InAGroup: Story = {
    args: { header: false },
    play: async ({ canvas, canvasElement }) => {
        await expect(canvas.getByText('Hello')).toBeVisible();
        await expect(canvas.queryByText('Ann Lee')).toBeNull();
        // One line: the time shown on hover doesn't make it taller.
        const row = canvasElement.querySelector<HTMLElement>(
            '[data-slot="chat-message"]',
        )!;
        await expect(row.getBoundingClientRect().height).toBeLessThan(30);
    },
};

/** Mentions show as names; the user's own stand out, as the message. */
export const Mentions: Story = {
    args: {
        message: message({
            body: `Hi <@${ME}> and <@${BOB}>`,
            mentions: [ME, BOB],
        }),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const mine = await canvas.findByText('@Me Myself', {}, WAIT);
        await expect(mine).toHaveClass('bg-amber-500/20');
        await expect(canvas.getByText('@Bob Day')).toHaveClass('bg-primary/10');
        await expect(
            canvasElement.querySelector('[data-slot="chat-message"]'),
        ).toHaveClass('border-amber-500');
    },
};

/** A deleted message says so, with no actions. */
export const Deleted: Story = {
    args: {
        can: can({ delete: false, edit: false, history: false }),
        message: message({ body: '', deleted_at: '2026-06-01T12:01:00Z' }),
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Message deleted')).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: 'Delete' }),
        ).toBeNull();
    },
};

/**
 * A former member's message (their data erased): deleted, by "Former
 * member", and faded.
 */
export const FormerMember: Story = {
    args: {
        can: can({ delete: false, edit: false, history: false }),
        message: message({
            author: null,
            body: '',
            deleted_at: '2026-06-01T12:01:00Z',
        }),
    },
    play: async ({ canvas, canvasElement }) => {
        await expect(canvas.getByText('Message deleted')).toBeVisible();
        await expect(canvas.getByText('Former member')).toBeVisible();
        await expect(
            canvasElement.querySelector('[data-slot="chat-message"]'),
        ).toHaveClass('opacity-70');
    },
};

/** "(edited)" opens the history for those allowed to see it. */
export const Edited: Story = {
    args: {
        can: can({ delete: false, edit: false, history: true }),
        message: message({ edited_at: '2026-06-01T12:01:00Z' }),
    },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: '(edited)' }, WAIT),
        );
        await expect(args.onHistory).toHaveBeenCalled();
    },
};

/** A bot changes its messages as it works: nothing says so. */
export const EditedByABot: Story = {
    args: {
        can: can({ history: true }),
        message: message({ author: BOT, edited_at: '2026-06-01T12:01:00Z' }),
    },
    play: async ({ canvas }) => {
        await expect(canvas.queryByText('(edited)')).toBeNull();
        await expect(await canvas.findByText('Memo', {}, WAIT)).toBeVisible();
        await expect(canvas.queryByText('(edited)')).toBeNull();
    },
};

/** The author edits and deletes their message (after confirming). */
export const Actions: Story = {
    args: {
        can: can({ delete: true, edit: true, history: false }),
        message: message({ author: ME }),
    },
    play: async ({ args, canvas, canvasElement }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Edit' }));
        await expect(args.onEditingChange).toHaveBeenCalledWith(true);
        await userEvent.click(canvas.getByRole('button', { name: 'Delete' }));
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Confirm' }),
        );
        await waitFor(() => expect(args.onDelete).toHaveBeenCalled());
    },
};

/** "Remind me about this" among its actions, when offered. */
export const RemindMe: Story = {
    args: { onRemind: fn() },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Remind me about this' }),
        );
        await expect(args.onRemind).toHaveBeenCalledOnce();
    },
};

/** A reminder already set: the crossed-out bell removes it instead. */
export const RemoveReminder: Story = {
    args: { onRemind: fn(), onUnremind: fn() },
    play: async ({ args, canvas }) => {
        await expect(
            canvas.queryByRole('button', { name: 'Remind me about this' }),
        ).toBeNull();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Remove the reminder' }),
        );
        await expect(args.onUnremind).toHaveBeenCalledOnce();
        await expect(args.onRemind).not.toHaveBeenCalled();
    },
};

/** Editing shows the text with names; Enter saves it with `<@id>`. */
export const Editing: Story = {
    args: {
        can: can({ delete: true, edit: true, history: false }),
        editing: true,
        message: message({
            author: ME,
            body: `Hi <@${ANN}>`,
            mentions: [ANN],
        }),
    },
    play: async ({ args, canvas }) => {
        const box = canvas.getByRole('textbox', { name: 'Edit the message' });
        await waitFor(() => expect(box).toHaveValue('Hi @Ann Lee'), WAIT);
        await userEvent.type(box, '!{Enter}');
        await expect(args.onEdit).toHaveBeenCalledWith(`Hi <@${ANN}>!`);
        await waitFor(() =>
            expect(args.onEditingChange).toHaveBeenCalledWith(false),
        );
    },
};

/** System messages read as sentences, with names. */
export const System: Story = {
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText(
                'Ann Lee added Bob Day and Me Myself.',
                {},
                WAIT,
            ),
        ).toBeVisible();
        await expect(
            canvas.getByText('Bob Day renamed the chat to “Ops”.'),
        ).toBeVisible();
    },
    render: () => (
        <>
            <ChatSystemMessage
                message={message({
                    author: null,
                    kind: 'system',
                    payload: {
                        by: ANN,
                        event: 'members_added',
                        users: [BOB, ME],
                    },
                })}
            />
            <ChatSystemMessage
                message={message({
                    author: null,
                    kind: 'system',
                    payload: { by: BOB, event: 'chat_renamed', name: 'Ops' },
                })}
            />
        </>
    ),
};

/** A message that failed to send says why, with Retry and Discard. */
export const NotSent: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByText(/plan’s message limit/)).toBeVisible();
        // Read-only: retrying can't help.
        await expect(
            canvas.getAllByRole('button', { name: 'Retry' }),
        ).toHaveLength(1);
        await expect(
            canvas.getAllByRole('button', { name: 'Discard' }),
        ).toHaveLength(2);
        await userEvent.click(canvas.getByRole('button', { name: 'Retry' }));
        await expect(canvas.getByText('retried')).toBeVisible();
    },
    render: () => {
        const [retried, setRetried] = React.useState(false);
        return (
            <>
                <ChatPendingMessage
                    me={ME}
                    message={{
                        body: 'Hello',
                        created_at: '2026-06-01T12:00:00Z',
                        failure: 'quota',
                        id: 'p1',
                        status: 'failed',
                    }}
                    onDiscard={() => undefined}
                    onRetry={() => setRetried(true)}
                />
                <ChatPendingMessage
                    me={ME}
                    message={{
                        body: 'Too late',
                        created_at: '2026-06-01T12:00:00Z',
                        failure: 'read-only',
                        id: 'p2',
                        status: 'failed',
                    }}
                    onDiscard={() => undefined}
                    onRetry={() => undefined}
                />
                {retried && <p>retried</p>}
            </>
        );
    },
};

/** Who is typing, by name. */
export const Typing: Story = {
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('Ann Lee is typing…', {}, WAIT),
        ).toBeVisible();
        await expect(
            canvas.getByText('Ann Lee and Bob Day are typing…'),
        ).toBeVisible();
        await expect(
            canvas.getByText('Several people are typing…'),
        ).toBeVisible();
    },
    render: () => (
        <>
            <ChatTypingIndicator typists={[ANN]} />
            <ChatTypingIndicator typists={[ANN, BOB]} />
            <ChatTypingIndicator typists={[ANN, BOB, ME]} />
        </>
    ),
};

/**
 * Reactions show their count, the user's own highlighted; a chip takes the
 * user's back, a quick one adds one.
 */
export const Reactions: Story = {
    args: {
        can: can({ react: true }),
        message: message({
            reactions: [
                { emoji: '👍', users: [ANN, ME] },
                { emoji: '🎉', users: [BOB] },
            ],
        }),
        onReact: fn(() => Promise.resolve()),
    },
    play: async ({ args, canvas }) => {
        const mine = await canvas.findByRole('button', {
            name: /reacted with 👍/,
        });
        await expect(mine).toHaveAttribute('aria-pressed', 'true');
        await expect(mine).toHaveTextContent('2');
        await waitFor(
            () =>
                expect(mine).toHaveAccessibleName(
                    'Ann Lee and you reacted with 👍',
                ),
            WAIT,
        );
        await userEvent.click(mine);
        await expect(args.onReact).toHaveBeenCalledWith('👍', false);
        await userEvent.click(
            canvas.getByRole('button', { name: /reacted with 🎉/ }),
        );
        await expect(args.onReact).toHaveBeenCalledWith('🎉', true);
        await userEvent.click(
            canvas.getByRole('button', { name: 'React with ❤️' }),
        );
        await expect(args.onReact).toHaveBeenCalledWith('❤️', true);
    },
};

/** A refused reaction says so. */
export const ReactionRefused: Story = {
    args: {
        can: can({ react: true }),
        onReact: fn(() => Promise.reject(new Error('too many'))),
    },
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'React with 👍' }),
        );
        await expect(await canvas.findByRole('alert')).toHaveTextContent(
            'The reaction could not be saved.',
        );
    },
};

/** The quoted message shows above the text and opens it. */
export const Quoting: Story = {
    args: {
        can: can({ pin: true, quote: true }),
        message: message({ body: 'Agreed', pinned: true, reply_to: 'm0' }),
        onOpenQuote: fn(),
        onPin: fn(() => Promise.resolve()),
        onQuote: fn(),
        quoted: message({ author: BOB, body: 'Shall we ship?', id: 'm0' }),
    },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: /Shall we ship\?/ }),
        );
        await expect(args.onOpenQuote).toHaveBeenCalled();
        await expect(canvas.getByText('Pinned')).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: 'Unpin' }));
        await expect(args.onPin).toHaveBeenCalledWith(false);
        await userEvent.click(canvas.getByRole('button', { name: 'Quote' }));
        await expect(args.onQuote).toHaveBeenCalled();
    },
};

/**
 * The quoted message reads as in the chat: names, no Markdown signs, the
 * workspace's emoji, and no link nor empty line in the button.
 */
export const QuotingFormatted: Story = {
    args: {
        message: message({ body: 'Agreed', reply_to: 'm0' }),
        onOpenQuote: fn(),
        quoted: message({
            author: BOB,
            body: [
                `<@${ANN}> and @here: **Thursday**, see [the plan](https://example.com) :open_day:`,
                '',
                '- ~~one~~ `two`',
                '- <b>three</b> :nope:',
            ].join('\n'),
            id: 'm0',
        }),
    },
    decorators: [
        (Story) => (
            <EmojiContext.Provider
                value={{ ...emojiDefault, custom: [OPEN_DAY] }}
            >
                <Story />
            </EmojiContext.Provider>
        ),
    ],
    play: async ({ canvas, canvasElement }) => {
        const quote = await waitFor(() => {
            const el = canvasElement.querySelector<HTMLElement>(
                '[data-slot="chat-quote"] > span:last-child',
            );
            if (!el?.textContent.includes('@Ann Lee')) {
                throw new Error('no name yet');
            }
            return el;
        }, WAIT);
        await within(quote).findByRole('img', { name: ':open_day:' }, WAIT);
        // The emoji's place in the text, on a copy.
        const copy = quote.cloneNode(true) as HTMLElement;
        copy.querySelector('img')?.replaceWith('(image)');
        await expect(copy.textContent).toBe(
            '@Ann Lee and @here: Thursday, see the plan (image)\none two\n<b>three</b> :nope:',
        );
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};

/** A quoted message that isn't loaded still opens. */
export const QuotingUnloaded: Story = {
    args: {
        message: message({ reply_to: 'far' }),
        onOpenQuote: fn(),
        quoted: null,
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Quoted message')).toBeVisible();
    },
};

/** A message with replies links to its thread; any message can start one. */
export const Thread: Story = {
    args: {
        can: can({ thread: true }),
        message: message({
            thread_last_reply_at: '2026-06-01T12:30:00Z',
            thread_replies_count: 3,
        }),
        onThread: fn(),
    },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: /3 replies/ }),
        );
        await expect(args.onThread).toHaveBeenCalledTimes(1);
        await userEvent.click(
            canvas.getByRole('button', { name: 'Reply in thread' }),
        );
        await expect(args.onThread).toHaveBeenCalledTimes(2);
        await expect(
            canvas.queryByRole('img', { name: /unread/ }),
        ).not.toBeInTheDocument();
    },
};

/** A followed thread with replies the user has not read: a dot. */
export const ThreadUnread: Story = {
    args: {
        can: can({ thread: true }),
        message: message({
            thread_last_reply_at: '2026-06-01T12:30:00Z',
            thread_replies_count: 3,
            unread_replies: 2,
        }),
        onThread: fn(),
    },
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByRole('img', { name: '2 unread replies' }),
        ).toBeInTheDocument();
        await userEvent.click(
            canvas.getByRole('button', { name: /3 replies/ }),
        );
        await expect(args.onThread).toHaveBeenCalledTimes(1);
    },
};

/**
 * A read-only workspace: the message, its reactions and its thread show;
 * no action (react, quote, pin, edit, delete, reminder), even with every
 * permission.
 */
export const ReadOnlyWorkspace: Story = {
    args: {
        can: can({
            delete: true,
            edit: true,
            pin: true,
            quote: true,
            react: true,
            thread: true,
        }),
        message: message({
            author: ME,
            reactions: [{ emoji: '👍', users: [ANN] }],
            thread_replies_count: 2,
        }),
        onPin: fn(() => Promise.resolve()),
        onQuote: fn(),
        onReact: fn(() => Promise.resolve()),
        onRemind: fn(),
        onThread: fn(),
    },
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    state: 'read_only',
                    workspace: { id: WORKSPACE } as Workspace,
                }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ args, canvas, canvasElement }) => {
        await expect(
            await canvas.findByRole(
                'button',
                { name: 'Ann Lee reacted with 👍' },
                WAIT,
            ),
        ).toBeDisabled();
        await expect(
            canvasElement.querySelector('[data-slot="chat-message-actions"]'),
        ).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: 'Add a reaction' }),
        ).toBeNull();
        // Its thread still opens, to read.
        await userEvent.click(
            canvas.getByRole('button', { name: /2 replies/ }),
        );
        await expect(args.onThread).toHaveBeenCalled();
    },
};

const BUTTONS = {
    actions: [
        {
            name: { en_US: 'Approve' },
            target: { key: 'approve', type: 'callback' },
        },
        { name: { en_US: 'My reminders' }, target: { type: 'reminders' } },
    ],
};

/** A bot's message, with its buttons. */
export const BotButtons: Story = {
    args: {
        can: can({ act: true }),
        message: message({ author: BOT, payload: BUTTONS }),
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', { name: 'Approve' }, WAIT),
        ).not.toHaveAttribute('aria-disabled');
        await expect(
            canvas.getByRole('link', { name: 'My reminders' }),
        ).toHaveAttribute('href', '/reminders');
    },
};

/** A read-only workspace: they lead to its pages, and tell the bot nothing. */
export const BotButtonsReadOnlyWorkspace: Story = {
    args: BotButtons.args,
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    state: 'read_only',
                    workspace: { id: WORKSPACE } as Workspace,
                }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', { name: 'Approve' }, WAIT),
        ).toHaveAttribute('aria-disabled', 'true');
        await expect(
            canvas.getByRole('link', { name: 'My reminders' }),
        ).toBeVisible();
    },
};

/** A request that is over, and all it may show. */
const OVER = {
    author: BOT,
    body: [
        `~~Request from Ana~~ **Handled** by <@${BOB}>, see <@${ME}>`,
        'The [report](https://example.com) and `code`',
        '> What was asked',
    ].join('\n\n'),
    files: [
        {
            id: 'f1',
            mime_type: 'application/pdf',
            name: 'report.pdf',
            size: 2048,
        },
    ],
    payload: {
        actions: [
            {
                name: { en_US: 'Reopen' },
                style: 'primary',
                target: { key: 'reopen', type: 'callback' },
            },
            {
                name: { en_US: 'Delete it' },
                style: 'danger',
                target: { key: 'delete', type: 'callback' },
            },
            {
                name: { en_US: 'Explain' },
                style: 'info',
                target: { key: 'explain', type: 'callback' },
            },
            {
                name: { en_US: 'My reminders' },
                target: { type: 'reminders' },
            },
            { disabled: true, name: { en_US: 'Approved' } },
        ],
        dimmed: true,
    },
    reactions: [{ emoji: '👍', users: [ANN] }],
    thread_replies_count: 2,
} as Partial<Message>;

const rowOf = (element: HTMLElement) =>
    element.querySelector<HTMLElement>('[data-slot="chat-message"]')!;

/** Whether each part of a message that may grey does. */
const greyed = (element: HTMLElement) =>
    [...element.querySelectorAll('[data-dim]')].map(
        (part) => getComputedStyle(part).filter !== 'none',
    );

/**
 * Dimmed by its bot, once it is over: greyed, and all of it still works. It
 * stays so with the focus in it, which shows.
 */
export const Dimmed: Story = {
    args: {
        can: can({ act: true, quote: true, react: true, thread: true }),
        message: message(OVER),
        onQuote: fn(),
        onReact: fn(() => Promise.resolve()),
        onThread: fn(),
    },
    play: async ({ args, canvas, canvasElement }) => {
        const reopen = await canvas.findByRole(
            'button',
            { name: 'Reopen' },
            WAIT,
        );
        const row = rowOf(canvasElement);
        await waitFor(() => expect(row).toHaveAttribute('data-dimmed'));
        await waitFor(() => expect(greyed(row)).toEqual([true, true]));
        // Not like a disabled one.
        const opacity = (button: HTMLElement) =>
            getComputedStyle(button).opacity;
        await expect(opacity(reopen)).toBe('1');
        await expect(reopen).not.toHaveAttribute('aria-disabled');
        await expect(
            Number(opacity(canvas.getByRole('button', { name: 'Approved' }))),
        ).toBeLessThan(0.7);
        // The actions over it don't grey.
        await expect(
            row
                .querySelector('[data-slot="chat-message-actions"]')!
                .closest('[data-dim]'),
        ).toBeNull();

        await userEvent.click(
            canvas.getByRole('button', { name: /2 replies/ }),
        );
        await expect(args.onThread).toHaveBeenCalledOnce();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Ann Lee reacted with 👍' }),
        );
        await expect(args.onReact).toHaveBeenCalledOnce();

        (canvasElement.ownerDocument.activeElement as HTMLElement).blur();
        await waitFor(() => expect(greyed(row)).toEqual([true, true]));
        await userEvent.tab();
        const focused = canvasElement.ownerDocument.activeElement!;
        await expect(focused.closest('[data-dim]')).not.toBeNull();
        await expect(getComputedStyle(focused).outlineStyle).toBe('solid');
        await expect(greyed(row)).toEqual([true, true]);
    },
};

/** Not dimmed: said otherwise, or not by a bot. */
export const NotDimmed: Story = {
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByText('Ann Lee', {}, WAIT);
        await expect(await canvas.findAllByText('Memo', {}, WAIT)).toHaveLength(
            2,
        );
        await expect(canvasElement.querySelector('[data-dimmed]')).toBeNull();
        await expect(greyed(canvasElement)).not.toContain(true);
    },
    render: (args) => (
        <>
            {[
                message({ author: ANN, payload: { dimmed: true } }),
                message({ author: BOT, id: 'm2', payload: { dimmed: 'true' } }),
                message({ author: BOT, id: 'm3', payload: { dimmed: false } }),
            ].map((m) => (
                <ChatMessage {...args} key={m.id} message={m} />
            ))}
        </>
    ),
};

let update: (payload: object) => void = () => undefined;

/** Dimmed, then not, while it shows: nothing moves. */
export const DimmedLive: Story = {
    args: { can: can({ act: true }) },
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByRole('button', { name: 'Reopen' }, WAIT);
        const row = rowOf(canvasElement);
        const boxes = () =>
            [...row.querySelectorAll('*')].map((e) => {
                const { height, width, x, y } = e.getBoundingClientRect();
                return [x, y, width, height];
            });
        const before = boxes();
        await expect(greyed(row)).toEqual([false, false]);
        for (const dimmed of [true, false]) {
            update({ ...OVER.payload, dimmed: dimmed || undefined });
            await waitFor(() => expect(greyed(row)).toEqual([dimmed, dimmed]));
            await expect(boxes()).toEqual(before);
        }
    },
    render: function Live(args) {
        const [payload, setPayload] = React.useState<object>({
            ...OVER.payload,
            dimmed: undefined,
        });
        React.useEffect(() => {
            update = setPayload;
        }, []);
        return (
            <ChatMessage {...args} message={message({ ...OVER, payload })} />
        );
    },
};

/** Deleted: its buttons go with its text. */
export const BotButtonsDeleted: Story = {
    args: {
        can: can({ act: true }),
        message: message({
            author: BOT,
            deleted_at: '2026-06-01T13:00:00Z',
            payload: BUTTONS,
        }),
    },
    play: async ({ canvas }) => {
        await canvas.findByText('Memo', undefined, WAIT);
        await expect(
            canvas.queryByRole('button', { name: 'Approve' }),
        ).toBeNull();
    },
};
