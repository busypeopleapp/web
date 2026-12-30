import type { ComponentType, ReactNode } from 'react';

import type {
    ChatsMessageOutput,
    DocumentsReminderOutput as Reminder,
} from '@busypeople/server/client/api';
import { ReminderDetails } from '@busypeople/ui/components/reminder-details';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, {
    type IAuthValue,
} from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import ChatsContext, { type Chat } from '@busypeople/ui/hooks/chats/context';
import chatsDefault from '@busypeople/ui/hooks/chats/default';
import PrivateChatsContext from '@busypeople/ui/hooks/private-chats/context';
import privateChatsDefault from '@busypeople/ui/hooks/private-chats/default';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import referencesDefault from '@busypeople/ui/hooks/references/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const BLOCK = '01a21734-fba1-7be6-9900-abf593949207';
const LONG = [
    'Check the quote before the call:',
    '- the price of <b>both</b> options, see https://example.com/quote (page 2).',
    '- **when** they can start',
    '',
    ...Array.from(
        { length: 40 },
        (_, i) => `${i + 1}. A question to ask them, and why it matters to us.`,
    ),
    'javascript:alert(1) and www.example.com stay text.',
].join('\n');

const reminder = (changes: Partial<Reminder> = {}): Reminder => ({
    block: null,
    chat: null,
    chat_name: null,
    created_by: 'me',
    date: '2026-12-03',
    description: null,
    disabled: false,
    disabled_at: null,
    document: null,
    document_name: null,
    done: false,
    done_at: null,
    due_at: '2026-12-03T09:00:00Z',
    id: 'r1',
    message: null,
    note: 'Call Ann',
    sent: false,
    sent_at: null,
    source: 'note',
    time: '10:00',
    user: 'me',
    zone: 'Europe/Paris',
    ...changes,
});

const fromChat = (changes: Partial<Reminder> = {}) =>
    reminder({
        chat: 'channel',
        chat_name: 'Sales',
        message: 'm1',
        source: 'chat',
        ...changes,
    });

const message = (changes: Partial<ChatsMessageOutput> = {}) =>
    ({
        author: 'ada',
        body: 'Can you **call** Ann?',
        created_at: '2026-12-01T10:00:00Z',
        id: 'm1',
        kind: 'text',
        seq: 5,
        ...changes,
    }) as ChatsMessageOutput;

/** What the chats' API answers; each story sets its own. */
const chatsIdMessagesGet = fn();
const chatsIdMessagesMessageIdThreadGet = fn();

const CHATS = new Map(
    (
        [
            { id: 'channel', kind: 'channel', visibility: 'public' },
            {
                id: 'private',
                kind: 'direct',
                peer: 'ada',
                visibility: 'private',
            },
        ] as Chat[]
    ).map((c) => [c.id, c]),
);

const Link = ({
    children,
    className,
    href,
}: {
    children: ReactNode;
    className?: string;
    href: string;
}) => (
    <a className={className} href={href} onClick={(e) => e.preventDefault()}>
        {children}
    </a>
);

/** What the server says of documents: `unknown` isn't known yet. */
const DOCUMENTS: Record<string, object> = {
    comment: { profile: 'comment' },
    'comment-hidden': {
        comment: { document: 'hidden-page', thread: 't1' },
        profile: 'comment',
    },
    'comment-page': {
        comment: { document: 'page', thread: 't1' },
        profile: 'comment',
    },
    'comment-task': {
        comment: { document: null, task: 'k1', thread: 't1' },
        profile: 'comment',
    },
    hidden: { restricted: true },
    'hidden-page': { restricted: true },
    milestone: { profile: 'milestone_description' },
    page: { name: 'Specs', profile: 'page' },
    task: { profile: 'task_description' },
};

const MEMBERS: Record<string, string> = { ada: 'Ada', bob: 'Bob' };

const withApp = (Story: ComponentType) => (
    <APIContext.Provider
        value={
            {
                ...apiDefault,
                chats: {
                    ...apiDefault.chats,
                    chatsIdMessagesGet,
                    chatsIdMessagesMessageIdThreadGet,
                },
                ready: true,
            } as unknown as IAPIValue
        }
    >
        <AuthContext.Provider
            value={
                {
                    ...authDefault,
                    ready: true,
                    user: { id: 'me', time_zone: 'Europe/Paris' },
                } as IAuthValue
            }
        >
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <ChatsContext.Provider
                    value={{ ...chatsDefault, chats: CHATS, ready: true }}
                >
                    <PrivateChatsContext.Provider
                        value={{
                            ...privateChatsDefault,
                            open: (_, m) =>
                                m.ciphertext === 'sealed'
                                    ? { content: { body: 'Our secret plan' } }
                                    : { failure: 'missing-key' },
                        }}
                    >
                        <ReferencesContext.Provider
                            value={{
                                ...referencesDefault,
                                active: true,
                                get: ((kind: string, id: string) =>
                                    kind === 'member'
                                        ? { first_name: MEMBERS[id] }
                                        : kind === 'task'
                                          ? { name: 'Ship it', number: 42 }
                                          : DOCUMENTS[
                                                id
                                            ]) as typeof referencesDefault.get,
                                // As the app does.
                                href: ((
                                    kind: string,
                                    id: string,
                                    value: {
                                        chat?: { id: string };
                                        comment?: {
                                            document?: string;
                                            thread: string;
                                        };
                                        profile?: string;
                                        thread_root?: null | string;
                                    },
                                ) =>
                                    kind === 'document'
                                        ? value.profile === 'comment'
                                            ? value.comment?.document
                                                ? `/docs/${value.comment.document}?thread=${value.comment.thread}`
                                                : value.comment
                                                  ? `/docs/${id}/open`
                                                  : null
                                            : value.profile === 'page'
                                              ? `/docs/${id}`
                                              : `/docs/${id}/open`
                                        : !id
                                          ? `/chats/${value.chat?.id}`
                                          : value.thread_root
                                            ? `/chats/${value.chat?.id}?message=${value.thread_root}&thread=${value.thread_root}`
                                            : `/chats/${value.chat?.id}?message=${id}`) as typeof referencesDefault.href,
                                linkComponent: Link,
                            }}
                        >
                            <Story />
                        </ReferencesContext.Provider>
                    </PrivateChatsContext.Provider>
                </ChatsContext.Provider>
            </WorkspaceContext.Provider>
        </AuthContext.Provider>
    </APIContext.Provider>
);

const meta: Meta<typeof ReminderDetails> = {
    args: {
        onDisable: fn(),
        onDone: fn(),
        onEdit: fn(),
        onEnable: fn(),
        onOpenChange: fn(),
        open: true,
        reminder: reminder(),
    },
    beforeEach: () => {
        chatsIdMessagesGet.mockReset();
        chatsIdMessagesMessageIdThreadGet.mockReset();
        chatsIdMessagesGet.mockResolvedValue({ data: { list: [message()] } });
    },
    component: ReminderDetails,
    decorators: [withApp],
    title: 'UI/ReminderDetails',
};

export default meta;
type Story = StoryObj<typeof ReminderDetails>;

/** The dialog, once it has faded in. */
const dialog = async (canvasElement: HTMLElement) => {
    const body = within(canvasElement.ownerDocument.body);
    const box = await body.findByRole('dialog');
    await waitFor(() => expect(box).toBeVisible());
    return box;
};

/** The user's own, not sent yet: all that can be done with it. */
export const Own: Story = {
    play: async ({ args, canvasElement }) => {
        const box = await dialog(canvasElement);
        await expect(box).toHaveAccessibleName('Call Ann');
        // Read from its start, not from a link or a button.
        await waitFor(() => expect(box).toHaveFocus());
        await expect(within(box).getByText('Not sent yet')).toBeVisible();
        await expect(within(box).queryByText('Set by')).toBeNull();
        await expect(within(box).queryByText('Time zone')).toBeNull();
        for (const [name, called] of [
            ['Don’t remind me', args.onDisable],
            ['Edit', args.onEdit],
            ['Mark as done', args.onDone],
        ] as const) {
            await userEvent.click(within(box).getByRole('button', { name }));
            await expect(called).toHaveBeenCalledWith(args.reminder);
        }
        await userEvent.keyboard('{Escape}');
        await expect(args.onOpenChange).toHaveBeenCalledWith(false);
    },
};

/**
 * A long description: its line breaks kept, only `http(s)` addresses as
 * links, no HTML nor Markdown; its actions stay within reach.
 */
export const LongDescription: Story = {
    args: { reminder: reminder({ description: LONG }) },
    play: async ({ canvasElement }) => {
        const box = await dialog(canvasElement);
        const text = box.querySelector<HTMLElement>(
            '[data-slot="plain-text"]',
        )!;
        await expect(text.textContent).toBe(LONG);
        await expect(getComputedStyle(text).whiteSpace).toContain('pre-wrap');
        await expect(text.querySelector('b, strong, li')).toBeNull();
        const links = within(text).getAllByRole('link');
        await expect(links).toHaveLength(1);
        await expect(links[0]).toHaveAttribute(
            'href',
            'https://example.com/quote',
        );
        await expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer');
        await waitFor(async () => {
            const done = within(box).getByRole('button', {
                name: 'Mark as done',
            });
            const { bottom } = done.getBoundingClientRect();
            await expect(bottom).toBeLessThanOrEqual(
                box.getBoundingClientRect().bottom,
            );
        });
    },
};

/** Set by someone, in another time zone: both said; it can't be edited. */
export const FromSomeoneElsewhere: Story = {
    args: {
        reminder: reminder({ created_by: 'ada', zone: 'America/New_York' }),
    },
    play: async ({ canvasElement }) => {
        const box = within(await dialog(canvasElement));
        await expect(box.getByText('Set by').nextSibling).toHaveTextContent(
            'Ada',
        );
        await expect(box.getByText('Time zone').nextSibling).toHaveTextContent(
            /America\/New_York \(.*4:00.*\)/,
        );
        await expect(box.queryByRole('button', { name: 'Edit' })).toBeNull();
        await expect(
            box.getByRole('button', { name: 'Mark as done' }),
        ).toBeVisible();
    },
};

/** Set for someone else: whom, and nothing to do with it here. */
export const ForSomeone: Story = {
    args: { reminder: reminder({ user: 'bob' }) },
    play: async ({ canvasElement }) => {
        const box = within(await dialog(canvasElement));
        await expect(box.getByText('For').nextSibling).toHaveTextContent('Bob');
        await expect(
            box.getAllByRole('button').map((b) => b.textContent),
        ).toEqual(['Close']);
    },
};

/** Sent: done, but no longer edited nor turned off. */
export const Sent: Story = {
    args: {
        reminder: reminder({ sent: true, sent_at: '2026-12-03T09:00:10Z' }),
    },
    play: async ({ canvasElement }) => {
        const box = within(await dialog(canvasElement));
        await expect(box.getByText(/^Sent .*2026/)).toBeVisible();
        await expect(box.queryByRole('button', { name: 'Edit' })).toBeNull();
        await expect(
            box.queryByRole('button', { name: 'Don’t remind me' }),
        ).toBeNull();
        await expect(
            box.getByRole('button', { name: 'Mark as done' }),
        ).toBeVisible();
    },
};

/** Without its notification: said, and turned back on while to come. */
export const WithoutNotification: Story = {
    args: {
        reminder: reminder({
            disabled: true,
            due_at: '2099-12-03T09:00:00Z',
        }),
    },
    play: async ({ args, canvasElement }) => {
        const box = within(await dialog(canvasElement));
        await expect(box.getByText('No notification')).toBeVisible();
        await expect(
            box.queryByRole('button', { name: 'Don’t remind me' }),
        ).toBeNull();
        await userEvent.click(box.getByRole('button', { name: 'Remind me' }));
        await expect(args.onEnable).toHaveBeenCalledWith(args.reminder);
    },
};

/** Linked to a page not known yet: a link already. */
export const LinkedToAPageNotKnownYet: Story = {
    args: {
        reminder: reminder({
            created_by: null,
            document: 'unknown',
            document_name: '',
            note: null,
            source: 'mention',
        }),
    },
    play: async ({ canvasElement }) => {
        const box = within(await dialog(canvasElement));
        await expect(box.getByRole('link', { name: '…' })).toHaveAttribute(
            'href',
            '/docs/unknown/open#date=2026-12-03T10:00',
        );
    },
};

/** A comment an older server says nothing more of: nowhere to go. */
export const LinkedToAComment: Story = {
    args: {
        reminder: reminder({
            created_by: null,
            document: 'comment',
            document_name: '',
            note: null,
            source: 'mention',
        }),
    },
    play: async ({ canvasElement }) => {
        const box = await dialog(canvasElement);
        await expect(box).toHaveAccessibleName('A comment');
        await expect(within(box).queryByText('Untitled')).toBeNull();
        await expect(within(box).queryByRole('link')).toBeNull();
    },
};

/** A date in a document without a name of its own. */
const ofDocument = (document: string) =>
    reminder({
        block: 'b1',
        created_by: null,
        document,
        document_name: '',
        note: null,
        source: 'mention',
    });

/** A comment on a page: which one, opened at its thread, not at its block. */
export const LinkedToACommentOnAPage: Story = {
    args: { reminder: ofDocument('comment-page') },
    play: async ({ canvasElement }) => {
        const box = await dialog(canvasElement);
        await expect(box).toHaveAccessibleName('A comment in Specs');
        await expect(within(box).queryByText('Untitled')).toBeNull();
        await expect(
            within(box).getByRole('link', { name: 'A comment in Specs' }),
        ).toHaveAttribute('href', '/docs/page?thread=t1');
    },
};

/** A comment on a task: which one, opened through it. */
export const LinkedToACommentOnATask: Story = {
    args: { reminder: ofDocument('comment-task') },
    play: async ({ canvasElement }) => {
        const box = await dialog(canvasElement);
        await expect(box).toHaveAccessibleName('A comment on #42 Ship it');
        await expect(within(box).queryByText('Untitled')).toBeNull();
        await expect(
            within(box).getByRole('link', { name: 'A comment on #42 Ship it' }),
        ).toHaveAttribute('href', '/docs/comment-task/open');
    },
};

/** A comment whose page can’t be read: no name given. */
export const LinkedToACommentOnSomethingHidden: Story = {
    args: { reminder: ofDocument('comment-hidden') },
    play: async ({ canvasElement }) => {
        const box = await dialog(canvasElement);
        await expect(box).toHaveAccessibleName('A comment');
        await expect(within(box).queryByText('Untitled')).toBeNull();
        await expect(
            within(box).getByRole('link', { name: 'A comment' }),
        ).toHaveAttribute('href', '/docs/hidden-page?thread=t1');
    },
};

/** One the reader can no longer see: no name, nor link. */
export const LinkedToAHiddenDocument: Story = {
    args: { reminder: ofDocument('hidden') },
    play: async ({ canvasElement }) => {
        const box = await dialog(canvasElement);
        await expect(box).toHaveAccessibleName('Reminder');
        await expect(within(box).queryByText('Untitled')).toBeNull();
        await expect(within(box).queryByRole('link')).toBeNull();
    },
};

/** A task’s description: said so, opened in its task at the date. */
export const LinkedToATaskDescription: Story = {
    args: { reminder: ofDocument('task') },
    play: async ({ canvasElement }) => {
        const box = await dialog(canvasElement);
        await expect(box).toHaveAccessibleName('A task description');
        await expect(within(box).queryByText('Untitled')).toBeNull();
        await expect(
            within(box).getByRole('link', { name: 'A task description' }),
        ).toHaveAttribute(
            'href',
            '/docs/task/open#block-b1&date=2026-12-03T10:00',
        );
    },
};

/** A milestone’s description: said so, opened in its milestone. */
export const LinkedToAMilestoneDescription: Story = {
    args: { reminder: ofDocument('milestone') },
    play: async ({ canvasElement }) => {
        const box = await dialog(canvasElement);
        await expect(box).toHaveAccessibleName('A milestone description');
        await expect(within(box).queryByText('Untitled')).toBeNull();
        await expect(
            within(box).getByRole('link', { name: 'A milestone description' }),
        ).toHaveAttribute(
            'href',
            '/docs/milestone/open#block-b1&date=2026-12-03T10:00',
        );
    },
};

/** Linked to a page: its name, opened at the block. */
export const LinkedToAPage: Story = {
    args: {
        reminder: reminder({
            block: BLOCK,
            created_by: null,
            document: 'page',
            document_name: 'Specs',
            note: null,
            source: 'mention',
        }),
    },
    play: async ({ canvasElement }) => {
        const box = await dialog(canvasElement);
        await expect(box).toHaveAccessibleName('Specs');
        const href = within(box)
            .getByRole('link', { name: 'Specs' })
            .getAttribute('href');
        await expect(href).toMatch(
            new RegExp(`^/docs/page#.*${BLOCK}&date=2026-12-03T10:00$`),
        );
    },
};

/** Linked to a page the reader can no longer see: its name alone. */
export const LinkedToAHiddenPage: Story = {
    args: {
        reminder: reminder({
            created_by: null,
            document: 'hidden',
            document_name: 'Plans',
            note: null,
            source: 'mention',
        }),
    },
    play: async ({ canvasElement }) => {
        const box = within(await dialog(canvasElement));
        await expect(box.getAllByText('Plans')).toHaveLength(2);
        await expect(box.queryByRole('link')).toBeNull();
    },
};

/** Linked to a channel, about none of its messages. */
export const LinkedToAChannel: Story = {
    args: { reminder: fromChat({ message: null }) },
    play: async ({ canvasElement }) => {
        const box = within(await dialog(canvasElement));
        await expect(box.getByRole('link', { name: 'Sales' })).toHaveAttribute(
            'href',
            '/chats/channel',
        );
        await expect(box.getAllByRole('link')).toHaveLength(1);
        await expect(chatsIdMessagesGet).not.toHaveBeenCalled();
    },
};

/** Linked to a message: who wrote it and its start, opening the chat there. */
export const LinkedToAMessage: Story = {
    args: { reminder: fromChat() },
    play: async ({ canvasElement }) => {
        const box = within(await dialog(canvasElement));
        const link = await box.findByRole('link', {
            name: /Ada\s*Can you call Ann\?/,
        });
        await expect(link).toHaveAttribute('href', '/chats/channel?message=m1');
        await expect(chatsIdMessagesGet).toHaveBeenCalledWith(
            'w1',
            'channel',
            undefined,
            undefined,
            'm1',
            1,
        );
    },
};

/** Linked to a thread's reply: found in its thread, which it opens. */
export const LinkedToAReply: Story = {
    args: { reminder: fromChat({ message: 'reply' }) },
    beforeEach: () => {
        chatsIdMessagesGet.mockResolvedValue({
            data: { list: [message({ id: 'root' })] },
        });
        chatsIdMessagesMessageIdThreadGet.mockResolvedValue({
            data: {
                replies: [
                    message({
                        author: 'bob',
                        body: 'I will',
                        id: 'reply',
                        thread_root: 'root',
                    }),
                ],
            },
        });
    },
    play: async ({ canvasElement }) => {
        const box = within(await dialog(canvasElement));
        await expect(
            await box.findByRole('link', { name: /Bob\s*I will/ }),
        ).toHaveAttribute('href', '/chats/channel?message=root&thread=root');
    },
};

/** Its message was deleted: the chat alone. */
export const DeletedMessage: Story = {
    args: { reminder: fromChat() },
    beforeEach: () => {
        chatsIdMessagesGet.mockResolvedValue({
            data: {
                list: [
                    message({ body: '', deleted_at: '2026-12-02T10:00:00Z' }),
                ],
            },
        });
    },
    play: async ({ canvasElement }) => {
        const root = await dialog(canvasElement);
        const box = within(root);
        await waitFor(() =>
            expect(root.querySelector('[data-slot="skeleton"]')).toBeNull(),
        );
        await expect(box.getByRole('link', { name: 'Sales' })).toBeVisible();
        await expect(box.getAllByRole('link')).toHaveLength(1);
        await expect(box.queryByText('Message')).toBeNull();
    },
};

/** The server no longer gives it: the chat alone too. */
export const UnreadableMessage: Story = {
    ...DeletedMessage,
    beforeEach: () => {
        chatsIdMessagesGet.mockRejectedValue(new Error('not found'));
    },
};

/** In a private chat: the other person's name, the message decrypted here. */
export const PrivateChat: Story = {
    args: {
        reminder: fromChat({ chat: 'private', chat_name: null, note: null }),
    },
    beforeEach: () => {
        chatsIdMessagesGet.mockResolvedValue({
            data: {
                list: [
                    message({
                        body: '',
                        ciphertext: 'sealed',
                        kind: 'encrypted',
                    }),
                ],
            },
        });
    },
    play: async ({ canvasElement }) => {
        const root = await dialog(canvasElement);
        const box = within(root);
        await expect(root).toHaveAccessibleName('About a message');
        await expect(box.getByRole('link', { name: 'Ada' })).toHaveAttribute(
            'href',
            '/chats/private',
        );
        await expect(
            await box.findByRole('link', { name: /Ada\s*Our secret plan/ }),
        ).toHaveAttribute('href', '/chats/private?message=m1');
    },
};

/** A private message this browser has no key for: the chat alone. */
export const PrivateChatWithoutKey: Story = {
    args: PrivateChat.args,
    beforeEach: () => {
        chatsIdMessagesGet.mockResolvedValue({
            data: {
                list: [message({ body: '', ciphertext: 'other-device' })],
            },
        });
    },
    play: async ({ canvasElement }) => {
        const root = await dialog(canvasElement);
        await waitFor(() =>
            expect(root.querySelector('[data-slot="skeleton"]')).toBeNull(),
        );
        await expect(within(root).getAllByRole('link')).toHaveLength(1);
    },
};

/** From an older server, without descriptions: shown, not edited. */
export const OlderServer: Story = {
    args: {
        // The field left out, not null.
        reminder: {
            ...reminder(),
            description: undefined,
        } as unknown as Reminder,
    },
    play: async ({ canvasElement }) => {
        const box = within(await dialog(canvasElement));
        await expect(box.queryByRole('button', { name: 'Edit' })).toBeNull();
        await expect(
            box.getByRole('button', { name: 'Mark as done' }),
        ).toBeVisible();
    },
};

/** No longer there: said so. */
export const Gone: Story = {
    args: { error: 'gone', reminder: null },
    play: async ({ canvasElement }) => {
        await expect(await dialog(canvasElement)).toHaveAccessibleDescription(
            /no longer exists/,
        );
    },
};
