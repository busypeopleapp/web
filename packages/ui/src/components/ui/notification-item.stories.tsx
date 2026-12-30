import { type ComponentType, type ReactNode, useEffect } from 'react';

import type {
    CalendarsApi,
    CalendarsCalendarOutput,
} from '@busypeople/server/client/api';
import {
    type Notification,
    NotificationItem,
} from '@busypeople/ui/components/notification-item';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import CalendarsContext from '@busypeople/ui/hooks/calendars/context';
import calendarsDefault from '@busypeople/ui/hooks/calendars/default';
import CallsContext from '@busypeople/ui/hooks/calls/context';
import callsDefault from '@busypeople/ui/hooks/calls/default';
import I18NProvider from '@busypeople/ui/hooks/i18n/provider';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import PageLocationContext from '@busypeople/ui/hooks/page-location/context';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import referencesDefault from '@busypeople/ui/hooks/references/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const onOpen = fn();

/** The documents mentioned: a page, a task's description, a comment… */
const DOCUMENTS: Record<string, object> = {
    comment: { name: '', profile: 'comment' },
    'comment-page': {
        comment: { document: 'page', thread: 't1' },
        profile: 'comment',
    },
    'comment-task': {
        comment: { task: 't42', thread: 't1' },
        profile: 'comment',
    },
    deleted: { deleted: true },
    milestone: { name: '', profile: 'milestone_description' },
    page: { name: 'Specs', profile: 'page' },
    task: { name: '', profile: 'task_description' },
};

/** The projects of tasks assigned. */
const PROJECTS: Record<string, object> = {
    hidden: { restricted: true },
    p1: { name: 'Website', slug: 'website' },
};

/** The tasks commented on, or assigned. */
const TASKS: Record<string, object> = {
    gone: { deleted: true },
    hidden: { restricted: true },
    t42: { name: 'Ship it', number: 42 },
};

const mention = (document: string, block = 'b1'): Notification => ({
    actor: 'u1',
    created_at: new Date().toISOString(),
    data: { block, document, version: 3 },
    id: `n-${document}`,
    kind: 'document.mention',
    read_at: null,
});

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

const withReferences = (Story: ComponentType) => (
    <ReferencesContext.Provider
        value={{
            ...referencesDefault,
            active: true,
            get: ((kind: string, id: string) =>
                kind === 'document'
                    ? DOCUMENTS[id]
                    : kind === 'task'
                      ? TASKS[id]
                      : kind === 'project'
                        ? PROJECTS[id]
                        : kind === 'member'
                          ? id === 'erased'
                              ? { deleted: true }
                              : { first_name: 'Ada' }
                          : undefined) as typeof referencesDefault.get,
            // As the app does: descriptions open through their owner.
            href: ((
                kind: string,
                id: string,
                value: {
                    chat?: { id: string };
                    comment?: { document?: string; thread: string };
                    number?: number;
                    profile?: string;
                    slug?: string;
                },
            ) =>
                kind === 'project'
                    ? `/projects/${value.slug}`
                    : kind === 'task'
                      ? `/t/${value.number}`
                      : kind === 'message' && value.chat
                        ? `/chats/${value.chat.id}${id ? `?message=${id}` : ''}`
                        : kind !== 'document' ||
                            (value.profile === 'comment' && !value.comment)
                          ? null
                          : value.comment?.document
                            ? `/docs/${value.comment.document}?thread=${value.comment.thread}`
                            : value.profile === 'page'
                              ? `/docs/${id}`
                              : `/docs/${id}/open`) as typeof referencesDefault.href,
            linkComponent: Link,
        }}
    >
        <ul className={cn('w-96')}>
            <Story />
        </ul>
    </ReferencesContext.Provider>
);

const meta: Meta<typeof NotificationItem> = {
    args: { onOpen },
    component: NotificationItem,
    decorators: [withReferences],
    title: 'UI/NotificationItem',
};

export default meta;
type Story = StoryObj<typeof NotificationItem>;

/** A page: its name, a link to the mention's block, read when opened. */
export const InAPage: Story = {
    args: { notification: mention('page') },
    play: async ({ canvas }) => {
        const link = canvas.getByRole('link', {
            name: /Ada mentioned you in Specs/,
        });
        await expect(link).toHaveAttribute('href', '/docs/page#block-b1');
        onOpen.mockClear();
        await userEvent.click(link);
        await expect(onOpen).toHaveBeenCalledOnce();
    },
};

/** A comment, when the server says where: opened at its thread. */
export const InACommentOnAPage: Story = {
    args: { notification: mention('comment-page') },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada mentioned you in a comment/,
            }),
        ).toHaveAttribute('href', '/docs/page?thread=t1');
    },
};

/** A task's description (no name of its own): said so, opened through its task. */
export const InATask: Story = {
    args: { notification: mention('task') },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada mentioned you in a task/,
            }),
        ).toHaveAttribute('href', '/docs/task/open#block-b1');
    },
};

/** A milestone's description. */
export const InAMilestone: Story = {
    args: { notification: mention('milestone') },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada mentioned you in a milestone/,
            }),
        ).toBeVisible();
    },
};

/** A comment: said so; nothing to open yet, still marked read. */
export const InAComment: Story = {
    args: { notification: mention('comment') },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('link')).toBeNull();
        onOpen.mockClear();
        await userEvent.click(
            canvas.getByRole('button', {
                name: /Ada mentioned you in a comment/,
            }),
        );
        await expect(onOpen).toHaveBeenCalledOnce();
    },
};

/** A deleted document: named so, no link. */
export const Deleted: Story = {
    args: { notification: mention('deleted') },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('Ada mentioned you in a deleted document'),
        ).toBeVisible();
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};

/** A page due for review: named, a link to the page. */
export const ReviewDue: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: { document: 'page', review_date: '2026-11-30' },
            id: 'n-review',
            kind: 'document.review_due',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: /Specs is due for review/ }),
        ).toHaveAttribute('href', '/docs/page');
    },
};

/** A reminder: its date (and time) and page, a link to the page. */
export const Reminder: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: { date: '2026-12-03', document: 'page', time: '14:30' },
            id: 'n-reminder',
            kind: 'document.reminder',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Reminder: Dec 3, 2026 14:30 in Specs/,
            }),
        ).toHaveAttribute('href', '/docs/page#date=2026-12-03T14:30');
    },
};

/** A chat reminder: its note, a link to the chat at its message. */
export const ChatReminderWithNote: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: {
                chat: 'c1',
                date: '2026-12-03',
                message: 'm1',
                note: 'Call Bob',
            },
            id: 'n-chat-reminder',
            kind: 'chat.reminder',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: /Reminder: Call Bob/ }),
        ).toHaveAttribute('href', '/chats/c1?message=m1');
    },
};

/** Without a note: about a message, or from its chat. */
export const ChatReminderWithoutNote: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: { chat: 'c1', date: '2026-12-03' },
            id: 'n-chat-reminder-2',
            kind: 'chat.reminder',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: /Reminder from a chat/ }),
        ).toHaveAttribute('href', '/chats/c1');
    },
};

/** Set by another member (with /remind): says who. */
export const ChatReminderFromSomeone: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: {
                chat: 'c1',
                created_by: 'u2',
                date: '2026-12-03',
                note: 'Send the quote',
            },
            id: 'n-chat-reminder-3',
            kind: 'chat.reminder',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada reminds you: Send the quote/,
            }),
        ).toHaveAttribute('href', '/chats/c1');
    },
};

const REMINDER = '01a21734-fba1-7be6-9900-abf593949207';

/**
 * A chat reminder with its id and excerpt: opens its details, and the chat
 * at its message through a link of its own.
 */
export const ChatReminderWithDetails: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: {
                chat: 'c1',
                date: '2026-12-03',
                excerpt: 'About the quote:\n<b>two</b> prices to check…',
                message: 'm1',
                note: 'Call Bob',
                reminder: REMINDER,
            },
            id: 'n-chat-reminder-4',
            kind: 'chat.reminder',
        },
    },
    play: async ({ canvas }) => {
        const details = canvas.getByRole('link', {
            name: /Reminder: Call Bob/,
        });
        await expect(details).toHaveAttribute('href', `/reminders/${REMINDER}`);
        // Plain text, never HTML.
        await expect(details).toHaveTextContent(
            'About the quote: <b>two</b> prices to check…',
        );
        const chat = canvas.getByRole('link', { name: 'Open the chat' });
        await expect(chat).toHaveAttribute('href', '/chats/c1?message=m1');
        onOpen.mockClear();
        await userEvent.click(chat);
        await expect(onOpen).toHaveBeenCalledTimes(1);
    },
};

/** A page's reminder with its id: its details, and the page. */
export const PageReminderWithDetails: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: {
                date: '2026-12-03',
                document: 'page',
                reminder: REMINDER,
            },
            id: 'n-reminder-2',
            kind: 'document.reminder',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: /in Specs/ }),
        ).toHaveAttribute('href', `/reminders/${REMINDER}`);
        await expect(
            canvas.getByRole('link', { name: 'Open the page' }),
        ).toHaveAttribute('href', '/docs/page#date=2026-12-03');
    },
};

/** A date's reminder, as the server sends it (`block` only lately). */
const reminded = (document: string, block?: string): Notification => ({
    ...mention(document),
    data: {
        ...(block ? { block } : {}),
        date: '2026-12-03',
        document,
        reminder: REMINDER,
    },
    id: `n-reminded-${document}`,
    kind: 'document.reminder',
});

/** With its block: the page at the date in it. */
export const PageReminderAtItsBlock: Story = {
    args: { notification: reminded('page', 'b1') },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /^Reminder: Dec 3, 2026 in Specs/,
            }),
        ).toHaveAttribute('href', `/reminders/${REMINDER}`);
        await expect(
            canvas.getByRole('link', { name: 'Open the page' }),
        ).toHaveAttribute('href', '/docs/page#block-b1&date=2026-12-03');
    },
};

/** In a comment on a page: opened at its thread, without the block. */
export const CommentReminderOnAPage: Story = {
    args: { notification: reminded('comment-page', 'b1') },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /^Reminder: Dec 3, 2026 in a comment in Specs/,
            }),
        ).toHaveAttribute('href', `/reminders/${REMINDER}`);
        await expect(
            canvas.getByRole('link', { name: 'Open the comment' }),
        ).toHaveAttribute('href', '/docs/page?thread=t1');
    },
};

/** In a comment on a task. */
export const CommentReminderOnATask: Story = {
    args: { notification: reminded('comment-task', 'b1') },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /^Reminder: Dec 3, 2026 in a comment on #42 Ship it/,
            }),
        ).toHaveAttribute('href', `/reminders/${REMINDER}`);
        await expect(
            canvas.getByRole('link', { name: 'Open the comment' }),
        ).toHaveAttribute('href', '/docs/comment-task/open');
    },
};

/** In a comment, from a server that doesn’t say where: its details only. */
export const CommentReminderOfAnOlderServer: Story = {
    args: { notification: reminded('comment') },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /^Reminder: Dec 3, 2026 in a comment/,
            }),
        ).toHaveAttribute('href', `/reminders/${REMINDER}`);
        await expect(canvas.getAllByRole('link')).toHaveLength(1);
    },
};

/** In a task’s description. */
export const TaskDescriptionReminder: Story = {
    args: { notification: reminded('task', 'b1') },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /^Reminder: Dec 3, 2026 in a task description/,
            }),
        ).toHaveAttribute('href', `/reminders/${REMINDER}`);
        await expect(
            canvas.getByRole('link', { name: 'Open the task' }),
        ).toHaveAttribute('href', '/docs/task/open#block-b1&date=2026-12-03');
    },
};

/** In a milestone’s description. */
export const MilestoneDescriptionReminder: Story = {
    args: { notification: reminded('milestone') },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /^Reminder: Dec 3, 2026 in a milestone description/,
            }),
        ).toHaveAttribute('href', `/reminders/${REMINDER}`);
        await expect(
            canvas.getByRole('link', { name: 'Open the milestone' }),
        ).toHaveAttribute('href', '/docs/milestone/open#date=2026-12-03');
    },
};

/** One set by hand: its details, nothing else to open. */
export const NoteReminderWithDetails: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: {
                created_by: 'me',
                excerpt: 'The ones of the office too',
                note: 'Water the plants',
                reminder: REMINDER,
            },
            id: 'n-note-2',
            kind: 'reminder',
        },
    },
    play: async ({ canvas }) => {
        const links = canvas.getAllByRole('link');
        await expect(links).toHaveLength(1);
        await expect(links[0]).toHaveAttribute(
            'href',
            `/reminders/${REMINDER}`,
        );
        await expect(links[0]).toHaveTextContent('The ones of the office too');
    },
};

/** An older notification: no id nor excerpt, straight to its chat. */
export const OlderChatReminder: Story = {
    ...ChatReminderWithNote,
    play: async ({ canvas }) => {
        const links = canvas.getAllByRole('link');
        await expect(links).toHaveLength(1);
        await expect(links[0]).toHaveAttribute('href', '/chats/c1?message=m1');
    },
};

/** A comment in a page: who, where; the link opens it at the thread. */
export const DocumentComment: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: { comment: 'c1', document: 'page', thread: 't1' },
            id: 'n-comment',
            kind: 'document.comment',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: /Ada commented in Specs/ }),
        ).toHaveAttribute('href', '/docs/page?thread=t1');
    },
};

/** Tasks of a project assigned to the member, by `actor`. */
const assigned = (
    tasks: string[],
    project = 'p1',
    actor = 'u1',
): Notification => ({
    ...mention('page'),
    actor,
    data: { project, tasks },
    id: 'n-task-assigned',
    kind: 'task.assigned',
});

/** A task assigned to the member: opens it. */
export const TaskAssigned: Story = {
    args: {
        notification: assigned(['t42']),
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: /Ada assigned you #42 Ship it/ }),
        ).toHaveAttribute('href', '/t/42');
    },
};

/** Several tasks assigned at once: their project, which it opens. */
export const TasksAssigned: Story = {
    args: {
        notification: assigned(['t42', 't43', 'gone']),
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada assigned you 3 tasks in Website/,
            }),
        ).toHaveAttribute('href', '/projects/website');
    },
};

/** Several tasks of a project the member no longer sees: no link. */
export const TasksAssignedHiddenProject: Story = {
    args: {
        notification: assigned(['t42', 't43'], 'hidden'),
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('Ada assigned you 2 tasks'),
        ).toBeVisible();
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};

/** The task assigned is gone: no link. */
export const TaskAssignedDeleted: Story = {
    args: {
        notification: assigned(['gone']),
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('Ada assigned you a deleted task'),
        ).toBeVisible();
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};

/** The member can no longer see the task assigned: no link. */
export const TaskAssignedNotVisible: Story = {
    args: {
        notification: assigned(['hidden']),
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText("Ada assigned you a task you can't see"),
        ).toBeVisible();
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};

/** Assigned by someone whose data was erased since. */
export const TaskAssignedFormerMember: Story = {
    args: {
        notification: assigned(['t42'], 'p1', 'erased'),
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Former member assigned you #42 Ship it/,
            }),
        ).toHaveAttribute('href', '/t/42');
    },
};

/**
 * A comment on a task assigned to the member: the link opens the task at
 * the thread.
 */
export const TaskComment: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: {
                comment: 'c1',
                project: 'p1',
                reason: 'assignee',
                task: 't42',
                thread: 'th1',
            },
            id: 'n-task-comment',
            kind: 'task.comment',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada commented on #42 Ship it, assigned to you/,
            }),
        ).toHaveAttribute('href', '/t/42?thread=th1');
    },
};

/** A comment on a task the member created. */
export const TaskCommentCreator: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: {
                comment: 'c1',
                project: 'p1',
                reason: 'creator',
                task: 't42',
                thread: 'th1',
            },
            id: 'n-task-creator',
            kind: 'task.comment',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada commented on #42 Ship it, which you created/,
            }),
        ).toBeVisible();
    },
};

/** A reply in a thread of a task the member takes part in. */
export const TaskCommentParticipant: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: {
                comment: 'c1',
                project: 'p1',
                reason: 'participant',
                task: 't42',
                thread: 'th1',
            },
            id: 'n-task-participant',
            kind: 'task.comment',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada replied in a thread you follow on #42 Ship it/,
            }),
        ).toBeVisible();
    },
};

/** Mentioned in a task comment; the task gone: no link. */
export const TaskCommentMention: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: {
                comment: 'c1',
                project: 'p1',
                reason: 'mention',
                task: 'gone',
                thread: 'th1',
            },
            id: 'n-task-mention',
            kind: 'task.comment',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(
                'Ada mentioned you in a comment on a deleted task',
            ),
        ).toBeVisible();
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};

/** A reviewer's decision on a page: approved, or changes asked for. */
export const DocumentApproval: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: {
                decision: 'changes_requested',
                document: 'page',
                version: 4,
            },
            id: 'n-approval',
            kind: 'document.approval',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada asked for changes to Specs/,
            }),
        ).toHaveAttribute('href', '/docs/page');
    },
};

/** A guest's approval: named as they gave it, and said to be external. */
export const GuestApproval: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: {
                decision: 'approved',
                document: 'page',
                guest: { id: 'g1', name: 'Joe' },
                version: 4,
            },
            id: 'n-guest-approval',
            kind: 'document.approval',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Joe \(external\) approved Specs/,
            }),
        ).toHaveAttribute('href', '/docs/page');
    },
};

/** A guest asked for changes: no actor, named as they gave it. */
export const GuestChangesRequested: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: {
                decision: 'changes_requested',
                document: 'page',
                guest: { id: 'g1', name: 'Joe' },
                version: 4,
            },
            id: 'n-guest-changes',
            kind: 'document.approval',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Joe \(external\) asked for changes to Specs/,
            }),
        ).toHaveAttribute('href', '/docs/page');
    },
};

/** A followed page updated: the link opens its version history. */
export const DocumentUpdated: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: { document: 'page', version: 12 },
            id: 'n-updated',
            kind: 'document.updated',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: /Ada updated Specs/ }),
        ).toHaveAttribute('href', '/docs/page?history=1');
    },
};

/**
 * The calendar side: the event route (its title, or gone), the user and
 * their default calendar, where invitations show.
 */
const withCalendars = (Story: ComponentType) => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            calendars: {
                calendarsEventsIdGet: (_w: string, id: string) =>
                    id === 'gone'
                        ? Promise.reject(new Error('not found'))
                        : Promise.resolve({ data: { id, title: 'Kickoff' } }),
            } as unknown as CalendarsApi,
        }}
    >
        <AuthContext.Provider
            value={{ ...authDefault, ready: true, user: { id: 'me' } as User }}
        >
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <CalendarsContext.Provider
                    value={{
                        ...calendarsDefault,
                        calendars: [
                            {
                                default: true,
                                id: 'mine',
                                kind: 'personal',
                                owner: 'me',
                            } as CalendarsCalendarOutput,
                        ],
                        enabled: true,
                    }}
                >
                    <Story />
                </CalendarsContext.Provider>
            </WorkspaceContext.Provider>
        </AuthContext.Provider>
    </APIContext.Provider>
);

/**
 * Invited: who, to what; it opens the event's dialog on the page the user
 * is on, to answer it there.
 */
export const CalendarInvitation: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: { calendar: 'theirs', event: 'e1' },
            id: 'n-invitation',
            kind: 'calendar.invitation',
        },
    },
    decorators: [withCalendars],
    play: async ({ canvas }) => {
        const link = await canvas.findByRole('link', {
            name: /Ada invited you to Kickoff/,
        });
        const href = new URL(link.getAttribute('href')!, location.href);
        await expect(href.pathname).toBe(location.pathname);
        await expect(href.searchParams.get('event')).toBe('e1');
        await expect(href.searchParams.get('event_calendar')).toBeNull();
    },
};

/**
 * With a router of the app that keeps the location to itself (the desktop
 * app): the page it is on, not the browser's address.
 */
export const CalendarInvitationInRouter: Story = {
    args: CalendarInvitation.args,
    decorators: [
        withCalendars,
        (Story) => (
            <PageLocationContext.Provider
                value={{ pathname: '/projects/apollo', search: '?tab=board' }}
            >
                <Story />
            </PageLocationContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        const link = await canvas.findByRole('link', {
            name: /Ada invited you to Kickoff/,
        });
        await expect(link).toHaveAttribute(
            'href',
            '/projects/apollo?tab=board&event=e1',
        );
    },
};

/**
 * A guest's answer to one occurrence: its day said, the event's dialog
 * opened where the user is, as the organizer's calendar shows it.
 */
export const CalendarAnswerForOneDay: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: {
                answer: 'accepted',
                attendee: 'u1',
                calendar: 'theirs',
                event: 'e1',
                occurrence: '2026-12-03T09:00:00',
            },
            id: 'n-answer',
            kind: 'calendar.answer',
        },
    },
    decorators: [withCalendars],
    play: async ({ canvas }) => {
        const link = await canvas.findByRole('link', {
            name: /Ada accepted Kickoff on Dec 3, 2026/,
        });
        const href = new URL(link.getAttribute('href')!, location.href);
        await expect(href.pathname).toBe(location.pathname);
        await expect(href.searchParams.get('event')).toBe('e1');
        await expect(href.searchParams.get('event_calendar')).toBe('theirs');
    },
};

/** The answer of someone invited by email: named by their address. */
export const CalendarAnswerFromOutside: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: {
                answer: 'declined',
                calendar: 'theirs',
                event: 'e1',
                external: { email: 'joe@client.example', id: 'x1' },
            },
            id: 'n-external',
            kind: 'calendar.answer',
        },
    },
    decorators: [withCalendars],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('link', {
                name: /joe@client.example declined Kickoff/,
            }),
        ).toBeVisible();
    },
};

/** "Maybe", for an event since deleted. */
export const CalendarMaybeToADeletedEvent: Story = {
    args: {
        notification: {
            ...mention('page'),
            data: {
                answer: 'tentative',
                attendee: 'u1',
                calendar: 'theirs',
                event: 'gone',
            },
            id: 'n-maybe',
            kind: 'calendar.answer',
        },
    },
    decorators: [withCalendars],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText(/Ada answered maybe to a deleted event/),
        ).toBeInTheDocument();
    },
};

const joinEvent = fn(() => Promise.resolve());

const withCalls = (Story: ComponentType) => (
    <CallsContext.Provider value={{ ...callsDefault, joinEvent }}>
        <Story />
    </CallsContext.Provider>
);

/**
 * Someone invited by email waits in the call of one occurrence: a click
 * joins that occurrence's call, as its organizer.
 */
export const CalendarGuestWaiting: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: {
                calendar: 'mine',
                event: 'e1',
                external: { email: 'joe@client.example', id: 'x1' },
                occurrence: '2026-12-03T09:00:00Z',
            },
            id: 'n-waiting',
            kind: 'calendar.guest_waiting',
        },
    },
    decorators: [withCalls, withCalendars],
    play: async ({ args, canvas }) => {
        joinEvent.mockClear();
        await userEvent.click(
            await canvas.findByRole('button', {
                name: /joe@client.example is waiting in the call of Kickoff/,
            }),
        );
        await expect(args.onOpen).toHaveBeenCalledWith(args.notification);
        await expect(joinEvent).toHaveBeenCalledWith(
            {
                event: 'e1',
                occurrence: '2026-12-03T09:00:00Z',
                organizer: true,
                title: 'Kickoff',
            },
            'video',
        );
    },
};

/** For a single event: no occurrence asked for. */
export const CalendarGuestWaitingForAnEvent: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: {
                calendar: 'mine',
                event: 'e1',
                external: { email: 'joe@client.example', id: 'x1' },
            },
            id: 'n-waiting-event',
            kind: 'calendar.guest_waiting',
        },
    },
    decorators: [withCalls, withCalendars],
    play: async ({ canvas }) => {
        joinEvent.mockClear();
        await userEvent.click(
            await canvas.findByRole('button', {
                name: /joe@client.example is waiting in the call of Kickoff/,
            }),
        );
        await expect(joinEvent).toHaveBeenCalledWith(
            expect.objectContaining({ event: 'e1', occurrence: undefined }),
            'video',
        );
    },
};

/** A reminder set by hand, by someone else: who, and its note. */
export const NoteReminderFromSomeone: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: 'u1',
            data: { created_by: 'u1', note: 'Send the quote' },
            id: 'n-note',
            kind: 'reminder',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada reminds you: Send the quote/,
            }),
        ).toHaveAttribute('href', '/reminders');
    },
};

/** The user's own: "Reminder: …". */
export const NoteReminderOwn: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: { created_by: 'me', note: 'Water the plants' },
            id: 'n-own-note',
            kind: 'reminder',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: /Reminder: Water the plants/ }),
        ).toBeInTheDocument();
    },
};

/** An admin changed the user's picture: who, linked to their picture. */
export const PictureSet: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: 'u1',
            data: {},
            id: 'n-picture-set',
            kind: 'member.picture_set',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada changed your profile picture/,
            }),
        ).toHaveAttribute('href', '/preferences#picture');
    },
};

/** An admin deleted the user's custom emoji: who, which, linked to the list. */
export const EmojiDeleted: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: 'u1',
            data: { shortcode: 'party_parrot' },
            id: 'n-emoji-deleted',
            kind: 'emoji.deleted',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Ada deleted your emoji :party_parrot:/,
            }),
        ).toHaveAttribute('href', '/workspace/emoji');
    },
};

/** Removed by someone no longer known: said without them. */
export const PictureRemovedWithoutActor: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: {},
            id: 'n-picture-removed',
            kind: 'member.picture_removed',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Your profile picture was removed/,
            }),
        ).toBeVisible();
    },
};

/** The user's data export is ready: opens their exports. */
export const ExportReady: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: { export: 'e1' },
            id: 'n-export-ready',
            kind: 'workspace.export_ready',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: /Your data export is ready/ }),
        ).toHaveAttribute('href', '/exports');
    },
};

/** It could not be built: opens their exports too, to ask again. */
export const ExportFailed: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: { export: 'e1' },
            id: 'n-export-failed',
            kind: 'workspace.export_failed',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: /Your data export failed/ }),
        ).toHaveAttribute('href', '/exports');
    },
};

/** A bot that refused the invitation to a chat's call, its reason if any. */
const refusal = (reason?: unknown): Notification => ({
    ...mention('page'),
    actor: null,
    data: {
        bot: 'bot1',
        call: 'c1',
        chat: 'general',
        name: 'Minutes',
        refused: true,
        ...(reason !== undefined && { reason }),
    },
    id: 'n-bot-refused',
    kind: 'call.bot_not_joined',
});

/** Switches a story to French. */
function InFrench({ children }: { children: ReactNode }) {
    const { setLocale } = useI18N();
    useEffect(() => {
        setLocale('fr_FR');
    }, [setLocale]);
    return children;
}

const inFrench = (Story: ComponentType) => (
    <I18NProvider>
        <InFrench>
            <Story />
        </InFrench>
    </I18NProvider>
);

/** A bot invited to a chat's call didn't join: opens the chat. */
export const BotNotJoined: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: { bot: 'bot1', call: 'c1', chat: 'general', name: 'Minutes' },
            id: 'n-bot',
            kind: 'call.bot_not_joined',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', {
                name: /Minutes did not join the call you invited it to/,
            }),
        ).toHaveAttribute('href', '/chats/general');
    },
};

/** The same in an event's call: opens the event. */
export const BotNotJoinedAnEvent: Story = {
    args: {
        notification: {
            ...mention('page'),
            actor: null,
            data: { bot: 'bot1', call: 'c1', event: 'e1', name: 'Minutes' },
            id: 'n-bot-event',
            kind: 'call.bot_not_joined',
        },
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('link').getAttribute('href')).toMatch(
            /event=e1/,
        );
    },
};

/** It refused, without saying why: opens the chat too. */
export const BotRefused: Story = {
    args: { notification: refusal() },
    play: async ({ canvas, canvasElement }) => {
        await expect(
            canvas.getByRole('link', {
                name: /^Minutes refused to join the call you invited it to/,
            }),
        ).toHaveAttribute('href', '/chats/general');
        await expect(canvasElement.querySelector('[lang]')).toBeNull();
    },
};

/** It said why, in the user's language. */
export const BotRefusedWithAReason: Story = {
    args: {
        notification: refusal({
            en_US: 'I am not set up in this workspace yet.',
            fr_FR: 'Je ne suis pas encore configuré dans cet espace de travail.',
        }),
    },
    decorators: [inFrench],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText(
                'Je ne suis pas encore configuré dans cet espace de travail.',
                undefined,
                { timeout: 5_000 },
            ),
        ).toHaveAttribute('lang', 'fr-FR');
        await expect(
            canvas.getByText(
                'Minutes a refusé de rejoindre l’appel auquel vous l’avez invité',
            ),
        ).toBeVisible();
        await expect(canvas.queryByText(/I am not set up/)).toBeNull();
    },
};

/** It said why in English only: marked as such, for a user in French. */
export const BotRefusedInEnglishOnly: Story = {
    args: {
        notification: refusal({
            en_US: 'I am not set up in this workspace yet.',
        }),
    },
    decorators: [inFrench],
    play: async ({ canvas }) => {
        await canvas.findByText(/^Minutes a refusé/, undefined, {
            timeout: 5_000,
        });
        await expect(
            canvas.getByText('I am not set up in this workspace yet.'),
        ).toHaveAttribute('lang', 'en-US');
    },
};

const LONG_REASON = 'I am not set up in this workspace yet. '
    .repeat(13)
    .slice(0, 499)
    .concat('.');

/** The longest reason: shortened, the row stays small. */
export const BotRefusedAtLength: Story = {
    args: { notification: refusal({ en_US: LONG_REASON }) },
    play: async ({ canvas }) => {
        await expect(LONG_REASON).toHaveLength(500);
        const reason = canvas.getByText(LONG_REASON);
        await expect(reason.scrollHeight).toBeGreaterThan(reason.clientHeight);
        await expect(reason.clientHeight).toBeLessThanOrEqual(60);
    },
};

/** Its words are shown as they are: no Markdown, HTML or link of theirs. */
export const BotRefusedInPlainText: Story = {
    args: {
        notification: refusal({
            en_US: '**Set me up** <b>here</b>: https://example.com/setup',
        }),
    },
    play: async ({ canvas }) => {
        const reason = canvas.getByText(
            '**Set me up** <b>here</b>: https://example.com/setup',
        );
        await expect(reason.children).toHaveLength(0);
        await expect(canvas.getAllByRole('link')).toHaveLength(1);
    },
};

/** A reason that can't be read: the sentence alone. */
export const BotRefusedWithAMalformedReason: Story = {
    play: async ({ canvas, canvasElement }) => {
        await expect(
            canvas.getAllByText(
                'Minutes refused to join the call you invited it to',
            ),
        ).toHaveLength(7);
        await expect(canvasElement.querySelector('[lang]')).toBeNull();
        await expect(canvas.queryByText('Not set up')).toBeNull();
    },
    render: ({ onOpen: open }) => (
        <>
            {['Not set up', 3, null, [], {}, { en_US: '' }, { en_US: 3 }].map(
                (reason, i) => (
                    <NotificationItem
                        key={i}
                        notification={refusal(reason)}
                        onOpen={open}
                    />
                ),
            )}
        </>
    ),
};
