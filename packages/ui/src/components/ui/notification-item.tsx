import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
} from 'react';

import { eventPeekHref } from '@busypeople/lib/calendars/event-peek';
import { blockHash, reminderHash } from '@busypeople/lib/documents/blocks';
import {
    isKnownNotification,
    notificationExternal,
    notificationGuest,
    notificationTarget,
    notificationTargets,
    notificationText,
} from '@busypeople/lib/notifications/kinds';
import type { NotificationsNotificationOutput } from '@busypeople/server/client/api';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useCalls from '@busypeople/ui/hooks/calls/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useResolvedMemberName } from '@busypeople/ui/hooks/members/use-member';
import usePageLocation from '@busypeople/ui/hooks/page-location/use';
import useReference, {
    useReferences,
} from '@busypeople/ui/hooks/references/use';
import {
    documentTarget,
    useDocumentPlace,
} from '@busypeople/ui/hooks/references/use-document-place';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { DateTime } from 'luxon';

/** A notification, as listed. */
export type Notification = NotificationsNotificationOutput;

/**
 * Who a notification is from: their name; "Former member" with none
 * (their data erased) or one the workspace no longer knows; "Someone"
 * while it's read.
 */
function actorLabel(
    __: (text: string) => string,
    nameOf: ReturnType<typeof useResolvedMemberName>,
    id: null | string | undefined,
    actor: ReturnType<typeof useReference<'member'>>,
): string {
    if (!id || actor?.deleted) return __('Former member');
    return (actor && nameOf(actor)) || __('Someone');
}

/**
 * Whether an item named by id is still being read: a reference is
 * undefined until the server said what it is.
 */
function unresolved(id: null | string | undefined, item: unknown): boolean {
    return !!id && item === undefined;
}

/** A task in a sentence: its number and name, or why it has none. */
function taskLabel(
    __: ReturnType<typeof useI18N>['__'],
    task: ReturnType<typeof useReference<'task'>>,
): string {
    if (task?.restricted) return __("a task you can't see");
    if (task?.deleted || !task?.number) return __('a deleted task');
    return __('#%1$d %2$s', task.number, task.name ?? '');
}

/**
 * Set by `NotificationText`: rows give it their text (and whether it still
 * waits for what it names) instead of rendering.
 */
const TextSinkContext = createContext<
    ((text: string, pending: boolean, href: null | string) => void) | null
>(null);

/** How long a text waits for what it names before it is given as it is. */
const TEXT_WAIT = 3000;

/**
 * A notification's text, as its row in the bell shows it, and the page its
 * row opens (null when it opens none), given once to `onText` and
 * rendering nothing: once what it names (who, which page…) is read, or
 * after a few seconds with what is known by then. Kinds the client doesn't
 * know give nothing.
 */
export function NotificationText({
    notification,
    onText,
}: {
    notification: Notification;
    onText: (text: string, href: null | string) => void;
}) {
    const latest = useRef<null | { href: null | string; text: string }>(null);
    const given = useRef(false);
    const callback = useRef(onText);
    useEffect(() => {
        callback.current = onText;
    }, [onText]);
    const give = useCallback((text: string, href: null | string) => {
        if (given.current) return;
        given.current = true;
        callback.current(text, href);
    }, []);
    const sink = useCallback(
        (text: string, pending: boolean, href: null | string) => {
            latest.current = { href, text };
            if (!pending) give(text, href);
        },
        [give],
    );
    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (latest.current) give(latest.current.text, latest.current.href);
        }, TEXT_WAIT);
        return () => window.clearTimeout(timer);
    }, [give]);
    return (
        <TextSinkContext.Provider value={sink}>
            <NotificationItem notification={notification} onOpen={noop} />
        </TextSinkContext.Provider>
    );
}

function noop() {}

interface INotificationItemProps {
    notification: Notification;
    /** Opened (clicked): to mark it read. */
    onOpen: (notification: Notification) => void;
}

/**
 * One notification: who did what, on what, and when; a link to it, unread
 * ones marked. Kinds the client doesn't know show nothing.
 */
export function NotificationItem({
    notification,
    onOpen,
}: INotificationItemProps) {
    if (!isKnownNotification(notification.kind)) return null;
    switch (notification.kind) {
        case 'document.approval':
            return (
                <DocumentApproval notification={notification} onOpen={onOpen} />
            );
        case 'document.updated':
            return (
                <DocumentUpdated notification={notification} onOpen={onOpen} />
            );
        case 'document.comment':
            return (
                <DocumentComment notification={notification} onOpen={onOpen} />
            );
        case 'document.mention':
            return (
                <DocumentMention notification={notification} onOpen={onOpen} />
            );
        case 'document.review_due':
            return <ReviewDue notification={notification} onOpen={onOpen} />;
        case 'document.reminder':
            return <Reminder notification={notification} onOpen={onOpen} />;
        case 'chat.reminder':
            return <ChatReminder notification={notification} onOpen={onOpen} />;
        case 'reminder':
            return <NoteReminder notification={notification} onOpen={onOpen} />;
        case 'task.assigned':
            return <TaskAssigned notification={notification} onOpen={onOpen} />;
        case 'task.comment':
            return <TaskComment notification={notification} onOpen={onOpen} />;
        case 'calendar.invitation':
            return (
                <CalendarInvitation
                    notification={notification}
                    onOpen={onOpen}
                />
            );
        case 'calendar.answer':
            return (
                <CalendarAnswer notification={notification} onOpen={onOpen} />
            );
        case 'calendar.guest_waiting':
            return (
                <CalendarGuestWaiting
                    notification={notification}
                    onOpen={onOpen}
                />
            );
        case 'call.bot_not_joined':
            return <BotNotJoined notification={notification} onOpen={onOpen} />;
        case 'member.picture_removed':
        case 'member.picture_set':
            return (
                <PictureChanged notification={notification} onOpen={onOpen} />
            );
        case 'emoji.deleted':
            return <EmojiDeleted notification={notification} onOpen={onOpen} />;
        case 'workspace.export_failed':
        case 'workspace.export_ready':
            return <ExportDone notification={notification} onOpen={onOpen} />;
        case 'integration.manifest_warning':
        case 'integration.terms_changed':
        case 'integration.update_pending':
        case 'integration.webhooks_paused':
            return (
                <IntegrationNotice
                    notification={notification}
                    onOpen={onOpen}
                />
            );
    }
}

/**
 * An integration needs a workspace admin: an update to approve, a manifest
 * that can't be read, new terms (privacy policy, license or publisher), its
 * webhook paused. Opens its page.
 */
function IntegrationNotice({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const { integrations: api } = useAPI();
    const { workspace } = useWorkspace();
    const id = notificationTarget(notification.data, 'integration');
    const workspaceId = workspace?.id;
    // Its name, while it's still there.
    const { data, loading } = useAPIQuery(
        () =>
            id && workspaceId
                ? api.integrationsIdGet(workspaceId, id)
                : Promise.resolve({ data: null }),
        [api, id, workspaceId],
        '@busypeople/ui/components/ui/notification-item:integration',
    );
    const name = data?.name;
    let text: string;
    switch (notification.kind) {
        case 'integration.update_pending':
            text = name
                ? __('%s asks for more access: approve its update', name)
                : __('An integration asks for more access: approve its update');
            break;
        case 'integration.manifest_warning':
            text = name
                ? __('The manifest of %s can’t be read', name)
                : __('An integration’s manifest can’t be read');
            break;
        case 'integration.terms_changed':
            text = name
                ? __(
                      '%s changed its terms, privacy policy, license or publisher',
                      name,
                  )
                : __(
                      'An integration changed its terms, privacy policy, license or publisher',
                  );
            break;
        default:
            text = name
                ? __('The webhook of %s failed for a day and was paused', name)
                : __(
                      'An integration’s webhook failed for a day and was paused',
                  );
    }
    return (
        <Row
            href={
                id
                    ? `/workspace/integrations/${encodeURIComponent(id)}`
                    : '/workspace/integrations'
            }
            notification={notification}
            pending={!!id && loading}
            onOpen={onOpen}
        >
            {text}
        </Row>
    );
}

/**
 * A bot the user invited to a call didn't join it in time, or refused to,
 * with its reason if it gave one: its integration's words, shown as they
 * are. Opens the call's chat, or its event: where it can be invited again.
 */
function BotNotJoined({ notification, onOpen }: INotificationItemProps) {
    const { __, locale } = useI18N();
    const { href } = useReferences();
    const location = usePageLocation();
    const { data } = notification;
    const chat = notificationTarget(data, 'chat');
    const event = notificationTarget(data, 'event');
    const name = notificationTarget(data, 'name');
    const refused = data?.refused === true;
    const reason = refused
        ? notificationText(data, 'reason', locale.code)
        : null;
    return (
        <Row
            detail={reason}
            href={
                chat
                    ? href('message', '', {
                          chat: { id: chat, kind: '', visibility: '' },
                      })
                    : event
                      ? eventPeekHref(location, event)
                      : null
            }
            notification={notification}
            onOpen={onOpen}
        >
            {refused
                ? name
                    ? __('%s refused to join the call you invited it to', name)
                    : __('A bot refused to join the call you invited it to')
                : name
                  ? __('%s did not join the call you invited it to', name)
                  : __('A bot did not join the call you invited it to')}
        </Row>
    );
}

/**
 * The user's data export is ready to download, or could not be built: both
 * open their exports.
 */
function ExportDone({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    return (
        <Row href="/exports" notification={notification} onOpen={onOpen}>
            {notification.kind === 'workspace.export_failed'
                ? __('Your data export failed')
                : __('Your data export is ready')}
        </Row>
    );
}

/**
 * An admin changed or removed the user's profile picture: who, when known
 * (else a sentence without them, as in the digest).
 */
function PictureChanged({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const nameOf = useResolvedMemberName();
    const actor = useReference('member', notification.actor ?? '');
    const who = actor && !actor.deleted ? nameOf(actor) : null;
    const removed = notification.kind === 'member.picture_removed';
    return (
        <Row
            href="/preferences#picture"
            notification={notification}
            pending={unresolved(notification.actor, actor)}
            onOpen={onOpen}
        >
            {removed
                ? who
                    ? __('%s removed your profile picture', who)
                    : __('Your profile picture was removed')
                : who
                  ? __('%s changed your profile picture', who)
                  : __('Your profile picture was changed')}
        </Row>
    );
}

/** A workspace admin deleted a custom emoji the user added. */
function EmojiDeleted({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const nameOf = useResolvedMemberName();
    const actor = useReference('member', notification.actor ?? '');
    const who = actorLabel(__, nameOf, notification.actor, actor);
    const shortcode = notificationTarget(notification.data, 'shortcode') ?? '';
    return (
        <Row
            href="/workspace/emoji"
            notification={notification}
            pending={unresolved(notification.actor, actor)}
            onOpen={onOpen}
        >
            {__('%s deleted your emoji :%s:', who, shortcode)}
        </Row>
    );
}

/**
 * A row: its text, its time, a dot while unread; a link when it can be,
 * else a button that does `onClick` (if any) once opened.
 */
function Row({
    aside,
    children,
    detail,
    href,
    notification,
    onClick,
    onOpen,
    pending = false,
}: {
    /** Another place it leads to, as a link of its own under it. */
    aside?: null | { href: string; label: string };
    children: string;
    /**
     * Someone's own words, under the text: plain, shortened when long, with
     * their language when known.
     */
    detail?: null | { locale?: string; text: string };
    href: null | string;
    notification: Notification;
    onClick?: () => void;
    onOpen: INotificationItemProps['onOpen'];
    /** What the text names is still being read (for `NotificationText`). */
    pending?: boolean;
}) {
    const { linkComponent: Link } = useReferences();
    const sink = useContext(TextSinkContext);
    const unread = !notification.read_at;
    useEffect(() => {
        sink?.(children, pending, href);
    }, [children, href, pending, sink]);
    // Its text only, for a notification outside the app.
    if (sink) return null;
    const className = cn(
        'flex',
        'gap-2',
        'hover:bg-accent',
        'items-start',
        'px-2',
        'py-2',
        'rounded-md',
        'text-left',
        'text-sm',
        'w-full',
    );
    const body = (
        <>
            <span
                aria-hidden
                className={cn(
                    'mt-1.5',
                    'rounded-full',
                    'shrink-0',
                    'size-2',

                    unread ? 'bg-primary' : 'bg-transparent',
                )}
            />
            <span
                className={cn(
                    'flex',
                    'flex-1',
                    'flex-col',
                    'gap-0.5',
                    'min-w-0',
                )}
            >
                <span className={cn(unread && 'font-medium')}>{children}</span>
                {detail && (
                    <span
                        className={cn(
                            'line-clamp-3',
                            'text-muted-foreground',
                            'wrap-anywhere',
                        )}
                        lang={detail.locale?.replace('_', '-')}
                    >
                        {detail.text}
                    </span>
                )}
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    <RelativeTime
                        at={notification.created_at}
                        focusable={false}
                    />
                </span>
            </span>
        </>
    );
    return (
        <li data-slot="notification-item" data-unread={unread || undefined}>
            {href && Link ? (
                <span
                    className={cn('block')}
                    // After the link's own click, never before (capture): a
                    // popup closed by `onOpen` would take the link away
                    // before it navigates, and the browser would load the
                    // page whole.
                    onClick={() => onOpen(notification)}
                >
                    <Link className={className} href={href}>
                        {body}
                    </Link>
                </span>
            ) : (
                <button
                    className={className}
                    type="button"
                    onClick={() => {
                        onOpen(notification);
                        onClick?.();
                    }}
                >
                    {body}
                </button>
            )}
            {aside && Link && (
                <span
                    className={cn('block', 'pb-2', 'pl-6', 'pr-2')}
                    onClick={() => onOpen(notification)}
                >
                    <Link
                        className={cn(
                            'focus-visible:outline-none',
                            'focus-visible:ring-2',
                            'focus-visible:ring-ring',
                            'hover:underline',
                            'rounded-xs',
                            'text-muted-foreground',
                            'text-xs',
                            'underline-offset-4',
                        )}
                        href={aside.href}
                    >
                        {aside.label}
                    </Link>
                </span>
            )}
        </li>
    );
}

/**
 * Where a reminder's notification leads: its details, and `direct`, what it
 * is about, as a link of its own (with a `label`). One sent before notifications named their
 * reminder leads straight to `direct`.
 */
function reminderLinks(
    data: Notification['data'],
    direct: null | string,
    label?: string,
): Pick<Parameters<typeof Row>[0], 'aside' | 'detail' | 'href'> {
    const id = notificationTarget(data, 'reminder');
    const excerpt = notificationTarget(data, 'excerpt');
    return {
        aside: id && direct && label ? { href: direct, label } : null,
        detail: excerpt ? { text: excerpt } : null,
        href: id ? `/reminders/${encodeURIComponent(id)}` : direct,
    };
}

/**
 * Someone mentioned the member in a document: a page, a task's or a
 * milestone's description (opened in its task or milestone), or a comment.
 * The link leads to the block that holds the mention; the page opens at
 * the top when that block is gone.
 */
function DocumentMention({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const nameOf = useResolvedMemberName();
    const { href } = useReferences();
    const documentId = notificationTarget(notification.data, 'document') ?? '';
    const block = notificationTarget(notification.data, 'block');
    const actorId = notification.actor ?? '';
    const document = useReference('document', documentId);
    const actor = useReference('member', actorId);

    const hidden = document?.restricted || document?.deleted;
    const profile = hidden ? undefined : document?.profile;
    const name = document?.deleted
        ? __('a deleted document')
        : document?.restricted
          ? __("a document you can't see")
          : document?.name || __('Untitled');
    const who = actorLabel(__, nameOf, notification.actor, actor);
    // A description has no name of its own (the server leaves it empty):
    // its kind said instead.
    const text =
        profile === 'task_description'
            ? __('%s mentioned you in a task', who)
            : profile === 'milestone_description'
              ? __('%s mentioned you in a milestone', who)
              : profile === 'comment'
                ? __('%s mentioned you in a comment', who)
                : __('%s mentioned you in %s', who, name);
    return (
        <Row
            href={documentTarget(href, documentId, document, blockHash(block))}
            notification={notification}
            pending={
                unresolved(documentId, document) || unresolved(actorId, actor)
            }
            onOpen={onOpen}
        >
            {text}
        </Row>
    );
}

/**
 * A page the member follows was updated (once an hour at most): the link
 * opens it on its version history, to see what changed.
 */
function DocumentUpdated({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const nameOf = useResolvedMemberName();
    const { href } = useReferences();
    const documentId = notificationTarget(notification.data, 'document') ?? '';
    const document = useReference('document', documentId);
    const actor = useReference('member', notification.actor ?? '');
    const hidden = document?.restricted || document?.deleted;
    const name = document?.deleted
        ? __('a deleted page')
        : document?.restricted
          ? __("a page you can't see")
          : document?.name || __('Untitled');
    const who = actorLabel(__, nameOf, notification.actor, actor);
    const target =
        document && !hidden ? href('document', documentId, document) : null;
    return (
        <Row
            href={target ? `${target}?history=1` : null}
            notification={notification}
            pending={
                unresolved(documentId, document) ||
                unresolved(notification.actor, actor)
            }
            onOpen={onOpen}
        >
            {__('%s updated %s', who, name)}
        </Row>
    );
}

/**
 * A reviewer decided on a page the member owns: approved it, or asked for
 * changes. The link opens the page.
 */
function DocumentApproval({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const nameOf = useResolvedMemberName();
    const { href } = useReferences();
    const documentId = notificationTarget(notification.data, 'document') ?? '';
    const decision = notificationTarget(notification.data, 'decision');
    const document = useReference('document', documentId);
    const actor = useReference('member', notification.actor ?? '');
    const hidden = document?.restricted || document?.deleted;
    const name = document?.deleted
        ? __('a deleted page')
        : document?.restricted
          ? __("a page you can't see")
          : document?.name || __('Untitled');
    const guest = notificationGuest(notification.data);
    const who = guest
        ? __('%s (external)', guest)
        : actorLabel(__, nameOf, notification.actor, actor);
    return (
        <Row
            href={
                document && !hidden
                    ? href('document', documentId, document)
                    : null
            }
            notification={notification}
            pending={
                unresolved(documentId, document) ||
                (!guest && unresolved(notification.actor, actor))
            }
            onOpen={onOpen}
        >
            {decision === 'changes_requested'
                ? __('%s asked for changes to %s', who, name)
                : __('%s approved %s', who, name)}
        </Row>
    );
}

/**
 * Someone commented in a page the member owns or a thread they're in: the
 * link opens the page at the thread.
 */
function DocumentComment({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const nameOf = useResolvedMemberName();
    const { href } = useReferences();
    const documentId = notificationTarget(notification.data, 'document') ?? '';
    const thread = notificationTarget(notification.data, 'thread');
    const document = useReference('document', documentId);
    const actor = useReference('member', notification.actor ?? '');
    const hidden = document?.restricted || document?.deleted;
    const name = document?.deleted
        ? __('a deleted page')
        : document?.restricted
          ? __("a page you can't see")
          : document?.name || __('Untitled');
    const who = actorLabel(__, nameOf, notification.actor, actor);
    const target =
        document && !hidden ? href('document', documentId, document) : null;
    return (
        <Row
            href={
                target && thread
                    ? `${target}?thread=${encodeURIComponent(thread)}`
                    : target
            }
            notification={notification}
            pending={
                unresolved(documentId, document) ||
                unresolved(notification.actor, actor)
            }
            onOpen={onOpen}
        >
            {__('%s commented in %s', who, name)}
        </Row>
    );
}

/**
 * Someone assigned the member one task, or several at once (one
 * notification for them all). The link opens the task, or the project of
 * the several.
 */
function TaskAssigned({ notification, onOpen }: INotificationItemProps) {
    const { __, __n } = useI18N();
    const nameOf = useResolvedMemberName();
    const { href } = useReferences();
    const tasks = notificationTargets(notification.data, 'tasks');
    const several = tasks.length > 1;
    // Only what the text names is read.
    const taskId = several ? '' : (tasks[0] ?? '');
    const projectId = several
        ? (notificationTarget(notification.data, 'project') ?? '')
        : '';
    const task = useReference('task', taskId);
    const project = useReference('project', projectId);
    const actor = useReference('member', notification.actor ?? '');
    const who = actorLabel(__, nameOf, notification.actor, actor);
    const taskShown = task && !task.restricted && !task.deleted;
    const projectShown = project && !project.restricted && !project.deleted;
    const count = tasks.length;
    return (
        <Row
            href={
                taskShown
                    ? href('task', taskId, task)
                    : projectShown
                      ? href('project', projectId, project)
                      : null
            }
            notification={notification}
            pending={
                unresolved(taskId, task) ||
                unresolved(projectId, project) ||
                unresolved(notification.actor, actor)
            }
            onOpen={onOpen}
        >
            {!several
                ? __('%1$s assigned you %2$s', who, taskLabel(__, task))
                : projectShown && project.name
                  ? __n(
                        '%1$s assigned you %2$d task in %3$s',
                        '%1$s assigned you %2$d tasks in %3$s',
                        count,
                        who,
                        count,
                        project.name,
                    )
                  : __n(
                        '%1$s assigned you %2$d task',
                        '%1$s assigned you %2$d tasks',
                        count,
                        who,
                        count,
                    )}
        </Row>
    );
}

/**
 * A comment on a task concerning the member: mentioned in it, or as the
 * task's assignee or creator, or in the thread. The link opens the task
 * at the thread.
 */
function TaskComment({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const nameOf = useResolvedMemberName();
    const { href } = useReferences();
    const taskId = notificationTarget(notification.data, 'task') ?? '';
    const thread = notificationTarget(notification.data, 'thread');
    const reason = notificationTarget(notification.data, 'reason');
    const task = useReference('task', taskId);
    const actor = useReference('member', notification.actor ?? '');
    const hidden = task?.restricted || task?.deleted;
    const who = actorLabel(__, nameOf, notification.actor, actor);
    const target = task && !hidden ? href('task', taskId, task) : null;
    const name = taskLabel(__, task);
    return (
        <Row
            href={
                target && thread
                    ? `${target}?thread=${encodeURIComponent(thread)}`
                    : target
            }
            notification={notification}
            pending={
                unresolved(taskId, task) ||
                unresolved(notification.actor, actor)
            }
            onOpen={onOpen}
        >
            {reason === 'mention'
                ? __('%1$s mentioned you in a comment on %2$s', who, name)
                : reason === 'assignee'
                  ? __('%1$s commented on %2$s, assigned to you', who, name)
                  : reason === 'creator'
                    ? __('%1$s commented on %2$s, which you created', who, name)
                    : reason === 'participant'
                      ? __(
                            '%1$s replied in a thread you follow on %2$s',
                            who,
                            name,
                        )
                      : __('%1$s commented on %2$s', who, name)}
        </Row>
    );
}

/**
 * A page the member reviews (or owns, without reviewers) is due for review:
 * its review date has come. The link opens the page.
 */
function ReviewDue({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const { href } = useReferences();
    const documentId = notificationTarget(notification.data, 'document') ?? '';
    const document = useReference('document', documentId);
    const hidden = document?.restricted || document?.deleted;
    const text = document?.deleted
        ? __('A deleted page was due for review')
        : document?.restricted
          ? __("A page you can't see is due for review")
          : __('%s is due for review', document?.name || __('Untitled'));
    return (
        <Row
            href={
                document && !hidden
                    ? href('document', documentId, document)
                    : null
            }
            notification={notification}
            pending={unresolved(documentId, document)}
            onOpen={onOpen}
        >
            {text}
        </Row>
    );
}

/**
 * A date the member asked to be reminded of (or the date of their to-do)
 * has come: "Reminder: <date> in <page>", or in a comment or a description,
 * which have no name. It opens the reminder, or where the date is.
 */
function Reminder({ notification, onOpen }: INotificationItemProps) {
    const { __, locale } = useI18N();
    const { href } = useReferences();
    const documentId = notificationTarget(notification.data, 'document') ?? '';
    const day = notificationTarget(notification.data, 'date') ?? '';
    const time = notificationTarget(notification.data, 'time');
    const { document, kind, name, on, pending } = useDocumentPlace(documentId);
    const parsed = DateTime.fromISO(day).setLocale(
        locale?.luxonCode ?? 'en-US',
    );
    const when = `${parsed.isValid ? parsed.toLocaleString(DateTime.DATE_MED) : day}${time ? ` ${time}` : ''}`;
    const say = (): { label: string; text: string } => {
        switch (kind) {
            case 'comment':
                return {
                    label: __('Open the comment'),
                    text: !name
                        ? __('Reminder: %s in a comment', when)
                        : on === 'task'
                          ? __('Reminder: %s in a comment on %s', when, name)
                          : __('Reminder: %s in a comment in %s', when, name),
                };
            case 'milestone_description':
                return {
                    label: __('Open the milestone'),
                    text: __('Reminder: %s in a milestone description', when),
                };
            case 'page':
                return {
                    label: __('Open the page'),
                    text: __(
                        'Reminder: %s in %s',
                        when,
                        name ?? __('Untitled'),
                    ),
                };
            case 'task_description':
                return {
                    label: __('Open the task'),
                    text: __('Reminder: %s in a task description', when),
                };
            default:
                return {
                    label: '',
                    text: document?.deleted
                        ? __('Reminder: %s in %s', when, __('a deleted page'))
                        : document?.restricted
                          ? __(
                                'Reminder: %s in %s',
                                when,
                                __("a page you can't see"),
                            )
                          : __('Reminder: %s', when),
                };
        }
    };
    const { label, text } = say();
    return (
        <Row
            {...reminderLinks(
                notification.data,
                documentTarget(
                    href,
                    documentId,
                    document,
                    // An older notification names no block: its date is enough.
                    reminderHash({
                        block: notificationTarget(notification.data, 'block'),
                        date: day,
                        time,
                    }),
                ),
                label,
            )}
            notification={notification}
            pending={pending}
            onOpen={onOpen}
        >
            {text}
        </Row>
    );
}

/**
 * A reminder set in a chat has come: its note, else "about a message", else
 * the chat it's from, then the start of its description. It opens the
 * reminder, or the chat, at the message if any.
 */
function ChatReminder({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const nameOf = useResolvedMemberName();
    const { href } = useReferences();
    const { chats } = useChats();
    const chatId = notificationTarget(notification.data, 'chat') ?? '';
    const message = notificationTarget(notification.data, 'message');
    const note = notificationTarget(notification.data, 'note');
    const createdBy = notificationTarget(notification.data, 'created_by');
    const chat = chats.get(chatId);
    const peerId = chat?.name ? '' : (chat?.peer ?? '');
    const peer = useReference('member', peerId);
    // Set by another member (/remind @someone): said so.
    const setter = useReference('member', createdBy ?? '');
    const setterName = setter ? nameOf(setter) : null;
    const chatName = chat?.name || (peer && nameOf(peer)) || __('a chat');
    const text = setterName
        ? note
            ? __('%s reminds you: %s', setterName, note)
            : message
              ? __('%s reminds you about a message', setterName)
              : __('%s reminds you, from %s', setterName, chatName)
        : note
          ? __('Reminder: %s', note)
          : message
            ? __('Reminder about a message')
            : __('Reminder from %s', chatName);
    // A chat's link, at the message when there's one.
    const target = chatId
        ? href('message', message ?? '', {
              chat: { id: chatId, kind: '', visibility: '' },
          })
        : null;
    return (
        <Row
            {...reminderLinks(notification.data, target, __('Open the chat'))}
            notification={notification}
            pending={unresolved(createdBy, setter) || unresolved(peerId, peer)}
            onOpen={onOpen}
        >
            {text}
        </Row>
    );
}

/**
 * An event's title, read through the event route (which guests can read
 * too): "…" while loading (`loading`), "a deleted event" once it's gone.
 */
function useEventTitle(eventId: string): { loading: boolean; title: string } {
    const { __ } = useI18N();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const { data, error } = useAPIQuery(
        () =>
            eventId && workspaceId
                ? api.calendarsEventsIdGet(workspaceId, eventId)
                : Promise.resolve({ data: null }),
        [api, eventId, workspaceId],
        '@busypeople/ui/components/ui/notification-item:event',
    );
    if (error) return { loading: false, title: __('a deleted event') };
    if (!data) return { loading: !!eventId, title: '…' };
    return { loading: false, title: data.title || __('(No title)') };
}

/**
 * An event's dialog over the page the member is on: to answer an
 * invitation, or see the event, without leaving it.
 */
function usePeekHref() {
    const page = usePageLocation();
    return (event: string, calendar?: null | string) =>
        eventPeekHref(page, event, calendar);
}

/**
 * The member was invited to an event: "Ada invited you to Kickoff". It
 * opens the event's dialog where they are, to answer it.
 */
function CalendarInvitation({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const peekHref = usePeekHref();
    const nameOf = useResolvedMemberName();
    const eventId = notificationTarget(notification.data, 'event') ?? '';
    const { loading, title } = useEventTitle(eventId);
    const actor = useReference('member', notification.actor ?? '');
    const who = actorLabel(__, nameOf, notification.actor, actor);
    return (
        <Row
            href={eventId ? peekHref(eventId) : null}
            notification={notification}
            pending={loading || unresolved(notification.actor, actor)}
            onOpen={onOpen}
        >
            {__('%s invited you to %s', who, title)}
        </Row>
    );
}

/**
 * A guest answered the member's event: accepted, declined or "maybe", for
 * the whole event or one occurrence (its day said). It opens the event's
 * dialog where the member is, as its calendar shows it.
 */
function CalendarAnswer({ notification, onOpen }: INotificationItemProps) {
    const { __, locale } = useI18N();
    const peekHref = usePeekHref();
    const nameOf = useResolvedMemberName();
    const eventId = notificationTarget(notification.data, 'event') ?? '';
    const calendar = notificationTarget(notification.data, 'calendar');
    const answer = notificationTarget(notification.data, 'answer');
    const occurrence = notificationTarget(notification.data, 'occurrence');
    const { loading, title } = useEventTitle(eventId);
    const actor = useReference('member', notification.actor ?? '');
    const who =
        notificationExternal(notification.data) ??
        actorLabel(__, nameOf, notification.actor, actor);
    const at = occurrence ? DateTime.fromISO(occurrence) : null;
    const what = at?.isValid
        ? __(
              '%s on %s',
              title,
              at
                  .setLocale(locale?.luxonCode ?? 'en-US')
                  .toLocaleString(DateTime.DATE_MED),
          )
        : title;
    const text =
        answer === 'accepted'
            ? __('%s accepted %s', who, what)
            : answer === 'declined'
              ? __('%s declined %s', who, what)
              : __('%s answered maybe to %s', who, what);
    return (
        <Row
            href={calendar && eventId ? peekHref(eventId, calendar) : null}
            notification={notification}
            pending={
                loading ||
                (!notificationExternal(notification.data) &&
                    unresolved(notification.actor, actor))
            }
            onOpen={onOpen}
        >
            {text}
        </Row>
    );
}

/**
 * Someone invited by email waits in the call of the member's event (or of
 * one occurrence of its series), with nobody from the workspace in it:
 * "<email> is waiting in the call of <event>". It joins the call (or the
 * one going on for that occurrence), so the organizer is there right away.
 */
function CalendarGuestWaiting({
    notification,
    onOpen,
}: INotificationItemProps) {
    const { __ } = useI18N();
    const { joinEvent } = useCalls();
    const eventId = notificationTarget(notification.data, 'event') ?? '';
    const occurrence = notificationTarget(notification.data, 'occurrence');
    const { loading, title } = useEventTitle(eventId);
    const who = notificationExternal(notification.data) ?? __('A guest');
    return (
        <Row
            href={null}
            notification={notification}
            pending={loading}
            onClick={
                eventId
                    ? () =>
                          void joinEvent(
                              {
                                  event: eventId,
                                  occurrence: occurrence ?? undefined,
                                  organizer: true,
                                  title,
                              },
                              'video',
                          )
                    : undefined
            }
            onOpen={onOpen}
        >
            {__('%s is waiting in the call of %s', who, title)}
        </Row>
    );
}

/**
 * A reminder set by hand has come: "Ada reminds you: <note>" when someone
 * else set it (its actor), else "Reminder: <note>", then the start of its
 * description. It opens the reminder, or the user's reminders.
 */
function NoteReminder({ notification, onOpen }: INotificationItemProps) {
    const { __ } = useI18N();
    const nameOf = useResolvedMemberName();
    const note = notificationTarget(notification.data, 'note') ?? '';
    const setter = useReference('member', notification.actor ?? '');
    const setterName = setter && !setter.deleted ? nameOf(setter) : null;
    return (
        <Row
            {...reminderLinks(notification.data, '/reminders')}
            notification={notification}
            pending={unresolved(notification.actor, setter)}
            onOpen={onOpen}
        >
            {setterName
                ? __('%s reminds you: %s', setterName, note)
                : __('Reminder: %s', note)}
        </Row>
    );
}
