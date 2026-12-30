import * as React from 'react';
import { Link } from 'react-router';

import { useOverdueReminders } from '@busypeople/app/layouts/use-overdue-reminders';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { usePendingInvitations } from '@busypeople/app/pages/workspace/calendar/use-pending-invitations';
import { useChatNames } from '@busypeople/app/pages/workspace/chats/use-chat-names';
import {
    documentPath,
    readOnlyPath,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import { useMyTasks } from '@busypeople/app/pages/workspace/home/use-my-tasks';
import { taskShortPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { reminderPath } from '@busypeople/app/pages/workspace/reminders/path';
import { useReminderKind } from '@busypeople/app/pages/workspace/reminders/use-reminder-kind';
import { compareStarts } from '@busypeople/lib/calendars/order';
import { isMuted, visibleUnread } from '@busypeople/lib/chats/unread';
import { hasReminderDetails } from '@busypeople/lib/reminders/rules';
import { type ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { DocumentName } from '@busypeople/ui/components/reminder-details';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { UserAvatar, UserHoverCard } from '@busypeople/ui/components/user';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useCalendarEvents from '@busypeople/ui/hooks/calendars/use-calendar-events';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberDisplayName,
    useMemberErased,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    AtSign,
    BellRing,
    CalendarCheck,
    CalendarClock,
    CircleAlert,
    FileSearch,
} from 'lucide-react';
import { DateTime } from 'luxon';

/** A row of a list in a card: a mark, a text cut to one line, a side note. */
function Row({
    children,
    note,
    noteTone,
    to,
}: {
    children: React.ReactNode;
    note?: React.ReactNode;
    noteTone?: 'late';
    to: string;
}) {
    return (
        <li>
            <Link
                className={cn(
                    '-mx-2',
                    'flex',
                    'gap-2',
                    'hover:bg-accent',
                    'items-center',
                    'px-2',
                    'py-1.5',
                    'rounded-md',
                    'text-sm',
                )}
                to={to}
            >
                <span className={cn('flex-1', 'min-w-0', 'truncate')}>
                    {children}
                </span>
                {note && (
                    <span
                        className={cn(
                            'shrink-0',
                            'tabular-nums',
                            'text-xs',
                            noteTone === 'late'
                                ? 'text-destructive'
                                : 'text-muted-foreground',
                        )}
                    >
                        {note}
                    </span>
                )}
            </Link>
        </li>
    );
}

/** A card of rows, with an empty line when there's none. */
function ListCard({
    action,
    children,
    description,
    empty,
    loading,
    title,
}: {
    action?: React.ReactNode;
    children?: React.ReactNode;
    description?: string;
    empty: string;
    loading?: boolean;
    title: string;
}) {
    const rows = React.Children.toArray(children).filter(Boolean);
    return (
        <Card className={cn('gap-3', 'min-w-0')}>
            <CardHeader>
                <CardTitle className={cn('text-base')}>{title}</CardTitle>
                {description && (
                    <CardDescription>{description}</CardDescription>
                )}
                {action && <CardAction>{action}</CardAction>}
            </CardHeader>
            <CardContent>
                {loading ? (
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        <Skeleton className={cn('h-5', 'w-3/4')} />
                        <Skeleton className={cn('h-5', 'w-1/2')} />
                    </div>
                ) : rows.length ? (
                    <ul className={cn('flex', 'flex-col')}>{rows}</ul>
                ) : (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {empty}
                    </p>
                )}
            </CardContent>
        </Card>
    );
}

/**
 * What waits for the user, as chips leading to it: invitations to answer,
 * pages to review, tasks late, unread mentions, reminders due. Nothing
 * when nothing waits.
 */
export function NeedsYou() {
    const { __, __n } = useI18N();
    const { pending } = usePendingInvitations();
    const overdueReminders = useOverdueReminders();
    const { chats, unread } = useChats();
    const { home: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const me = user?.id ?? '';
    // The counts the app doesn't follow live (pages to review, tasks).
    const { data: summary } = useAPIQuery(
        () =>
            workspace
                ? api.homeSummaryGet(workspace.id)
                : Promise.resolve({ data: null }),
        [api, workspace],
        '@busypeople/app/pages/workspace/home:summary',
    );
    // Live: invitations, mentions and reminders follow the menu's badges.
    const mentions = [...chats.values()].reduce((sum, chat) => {
        const counts = unread.get(chat.id);
        return counts && !isMuted(chat.membership) && chat.state !== 'archived'
            ? sum + counts.mentions
            : sum;
    }, 0);
    const reviews = summary?.reviews_due ?? 0;
    const late = summary?.tasks_overdue ?? 0;
    const today = summary?.tasks_due_today ?? 0;

    const chips = [
        pending.length > 0 && {
            href: '/calendar/home',
            icon: CalendarCheck,
            label: __n(
                '%d invitation to answer',
                '%d invitations to answer',
                pending.length,
                pending.length,
            ),
            tone: 'info',
        },
        !!reviews && {
            href: `/docs?reviewer=${encodeURIComponent(me)}&status=in_review`,
            icon: FileSearch,
            label: __n(
                '%d page to review',
                '%d pages to review',
                reviews,
                reviews,
            ),
            tone: 'warn',
        },
        late > 0 && {
            href: '#my-tasks',
            icon: CircleAlert,
            label: __n('%d task late', '%d tasks late', late, late),
            tone: 'late',
        },
        today > 0 && {
            href: '#my-tasks',
            icon: CalendarClock,
            label: __n('%d task due today', '%d tasks due today', today, today),
            tone: 'warn',
        },
        mentions > 0 && {
            href: '/chats',
            icon: AtSign,
            label: __n('%d mention', '%d mentions', mentions, mentions),
            tone: 'plain',
        },
        overdueReminders > 0 && {
            href: '/reminders',
            icon: BellRing,
            label: __n(
                '%d reminder due',
                '%d reminders due',
                overdueReminders,
                overdueReminders,
            ),
            tone: 'plain',
        },
    ].filter(Boolean) as {
        href: string;
        icon: typeof BellRing;
        label: string;
        tone: 'info' | 'late' | 'plain' | 'warn';
    }[];

    if (!chips.length) {
        return (
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__('Nothing waits for you. Have a good day.')}
            </p>
        );
    }
    return (
        <nav
            aria-label={__('What needs you')}
            className={cn('flex', 'flex-wrap', 'gap-2')}
        >
            {chips.map(({ href, icon: Icon, label, tone }) => (
                <Link
                    className={cn(
                        'border',
                        'flex',
                        'font-medium',
                        'gap-1.5',
                        'hover:opacity-80',
                        'items-center',
                        'px-3',
                        'py-1.5',
                        'rounded-lg',
                        'text-sm',

                        tone === 'late' && [
                            'bg-destructive/10',
                            'border-transparent',
                            'text-destructive',
                        ],
                        tone === 'warn' && [
                            'bg-amber-500/15',
                            'border-transparent',
                            'text-amber-700',
                            'dark:text-amber-300',
                        ],
                        tone === 'info' && [
                            'bg-blue-500/15',
                            'border-transparent',
                            'text-blue-700',
                            'dark:text-blue-300',
                        ],
                        tone === 'plain' && 'bg-card',
                    )}
                    key={href + label}
                    to={href}
                >
                    <Icon aria-hidden className={cn('size-4')} />
                    {label}
                </Link>
            ))}
        </nav>
    );
}

/**
 * The user's day (or their next `days` days): their calendars' events,
 * invitations marked.
 */
export function AgendaCard({
    days = 1,
    title,
}: {
    days?: number;
    title?: string;
}) {
    const { __, locale } = useI18N();
    const zone = useTimeZone();
    const { calendars, enabled } = useCalendars();
    const { user } = useAuth();
    const [day] = React.useState(() =>
        DateTime.now().setZone(zone).startOf('day'),
    );
    const mine = calendars.filter(
        (c) => c.kind === 'personal' && c.owner === user?.id,
    );
    const events = useCalendarEvents(
        mine.map((c) => c.id),
        day.toUTC().toISO()!,
        day.plus({ days }).toUTC().toISO()!,
    );
    if (!enabled) return null;
    const list = mine
        .flatMap((c) =>
            (events.byCalendar.get(c.id) ?? []).map((o) => ({ c, o })),
        )
        .filter(({ o }) => !(o.invitation && o.answer === 'declined'))
        .sort((a, b) =>
            a.o.all_day === b.o.all_day
                ? compareStarts(a.o, b.o)
                : a.o.all_day
                  ? -1
                  : 1,
        );
    const time = (iso: string) =>
        DateTime.fromISO(iso)
            .setZone(zone)
            .setLocale(locale.luxonCode)
            .toLocaleString(DateTime.TIME_SIMPLE);
    return (
        <ListCard
            action={
                <Button asChild size="sm" variant="ghost">
                    <Link to="/calendar">{__('Open the calendar')}</Link>
                </Button>
            }
            empty={
                days > 1
                    ? __('Nothing in your calendar this week.')
                    : __('Nothing in your calendar today.')
            }
            loading={events.loading && !list.length}
            title={title ?? __('Today')}
        >
            {list.map(({ c, o }) => (
                <Row
                    key={`${o.event}:${o.start}`}
                    note={
                        days > 1
                            ? `${DateTime.fromISO(o.start)
                                  .setZone(zone)
                                  .setLocale(locale.luxonCode)
                                  .toFormat(
                                      'ccc',
                                  )} ${o.all_day ? '' : time(o.start)}`.trim()
                            : o.all_day
                              ? __('All day')
                              : time(o.start)
                    }
                    to={`/calendar/${c.id}/events/${o.event}`}
                >
                    <span
                        className={cn(
                            o.invitation &&
                                o.answer === 'needs_action' &&
                                'italic',
                        )}
                    >
                        {o.details?.masked
                            ? __('Private event')
                            : o.details?.title || __('(No title)')}
                    </span>
                    {o.invitation && o.answer === 'needs_action' && (
                        <span
                            className={cn(
                                'dark:text-blue-300',
                                'ml-2',
                                'text-blue-700',
                                'text-xs',
                            )}
                        >
                            {__('Invitation')}
                        </span>
                    )}
                </Row>
            ))}
        </ListCard>
    );
}

/** The user's open tasks across projects, late ones first. */
export function MyTasksCard() {
    const { __, __n, locale } = useI18N();
    const zone = useTimeZone();
    const { data, loading } = useMyTasks();
    const today = DateTime.now().setZone(zone).startOf('day');
    const more = data ? data.total - data.list.length : 0;
    return (
        <div id="my-tasks">
            <ListCard
                action={
                    more > 0 ? (
                        <span
                            className={cn('text-muted-foreground', 'text-xs')}
                        >
                            {__n('%d more', '%d more', more, more)}
                        </span>
                    ) : undefined
                }
                description={__('Assigned to you, across your projects')}
                empty={__('No open task assigned to you.')}
                loading={loading && !data}
                title={__('My tasks')}
            >
                {(data?.list ?? []).map((task) => {
                    const due = task.due_date
                        ? DateTime.fromISO(task.due_date)
                              .setZone(zone)
                              .setLocale(locale.luxonCode)
                        : null;
                    // Late: due a day before today, in the user's zone.
                    const late = !!due && due.startOf('day') < today;
                    const dueToday = !!due && due.hasSame(today, 'day');
                    return (
                        <Row
                            key={task.id}
                            // Said as a due date, not only by its color.
                            note={
                                due ? (
                                    late ? (
                                        <RelativeTime
                                            at={due}
                                            dateOnly
                                            focusable={false}
                                            sentence={(ago) =>
                                                __('Due %s', ago)
                                            }
                                        />
                                    ) : dueToday ? (
                                        __('Due today')
                                    ) : (
                                        __(
                                            'Due %s',
                                            due.toLocaleString({
                                                day: 'numeric',
                                                month: 'short',
                                            }),
                                        )
                                    )
                                ) : (
                                    task.project.name
                                )
                            }
                            noteTone={late ? 'late' : undefined}
                            to={taskShortPath(task.number)}
                        >
                            <span className={cn('text-muted-foreground')}>
                                #{task.number}
                            </span>{' '}
                            {task.name}
                            <ViaAppBadges
                                className={cn('ml-1.5')}
                                created={task.created_via_app}
                                focusable={false}
                                updated={task.updated_via_app}
                            />
                            {/* A subtask: under it, the task it's part of. */}
                            {task.parent && (
                                <span
                                    className={cn(
                                        'block',
                                        'text-muted-foreground',
                                        'text-xs',
                                        'truncate',
                                    )}
                                >
                                    {__(
                                        'in #%1$d %2$s',
                                        task.parent.number,
                                        task.parent.name,
                                    )}
                                </span>
                            )}
                        </Row>
                    );
                })}
            </ListCard>
        </div>
    );
}

/**
 * Chats with unread messages, the most recent first: `limit` of them (6),
 * all of them with none.
 */
export function UnreadChatsCard({ limit = 6 }: { limit?: null | number }) {
    const { __ } = useI18N();
    const { chats, reactionSeqs, ready, unread } = useChats();
    const all = [...chats.values()];
    const name = useChatNames(all);
    const waiting = all
        .map((chat) => {
            const counts = unread.get(chat.id);
            const n = counts
                ? visibleUnread(counts, reactionSeqs.get(chat.id))
                : 0;
            return { chat, counts, n };
        })
        .filter(
            ({ chat, counts, n }) =>
                (n > 0 || (counts?.mentions ?? 0) > 0) &&
                chat.state !== 'archived' &&
                !isMuted(chat.membership),
        )
        .sort((a, b) => (b.counts?.last_seq ?? 0) - (a.counts?.last_seq ?? 0))
        .slice(0, limit ?? undefined);
    return (
        <ListCard
            empty={__('You’re all caught up.')}
            loading={!ready}
            title={__('Unread')}
        >
            {waiting.map(({ chat, counts, n }) => (
                <Row
                    key={chat.id}
                    note={counts?.mentions ? `@${counts.mentions}` : String(n)}
                    to={`/chats/${chat.id}`}
                >
                    {name(chat as Chat)}
                </Row>
            ))}
        </ListCard>
    );
}

/** Pages the user opened lately. */
export function RecentPagesCard({
    read = false,
    title,
}: {
    /** Opens them to read (`?readonly`), not to edit. */
    read?: boolean;
    title?: string;
}) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { data, loading } = useAPIQuery(
        () =>
            workspace
                ? api.documentsRecentGet(workspace.id)
                : Promise.resolve({ data: null }),
        [api, workspace],
        '@busypeople/app/pages/workspace/home:recent',
    );
    const pages = (data?.list ?? [])
        .filter((d) => d.profile === 'page')
        .slice(0, 5);
    return (
        <ListCard
            description={
                title
                    ? undefined
                    : __(
                          'The pages you opened lately, to pick up where you left off.',
                      )
            }
            empty={__('Pages you open show here.')}
            loading={loading && !data}
            title={title ?? __('Your recent pages')}
        >
            {pages.map((d) => (
                <Row
                    key={d.id}
                    note={<RelativeTime at={d.updated_at} focusable={false} />}
                    to={read ? readOnlyPath(d.id) : documentPath(d.id)}
                >
                    {d.name || __('Untitled')}
                    <ViaAppBadges
                        className={cn('ml-1.5')}
                        created={d.created_via_app}
                        focusable={false}
                        updated={d.updated_via_app}
                    />
                </Row>
            ))}
        </ListCard>
    );
}

/** The user's next reminders, those due first. */
export function RemindersCard() {
    const { __, __p, locale } = useI18N();
    const zone = useTimeZone();
    const { documents: api, workspaces } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const displayName = useMemberDisplayName();
    const reminderKind = useReminderKind();
    const { data, loading } = useAPIQuery(
        async () => {
            if (!workspace) return { data: [] };
            const [overdue, upcoming] = await Promise.all([
                api.documentsRemindersGet(workspace.id, 'items=0-4', 'overdue'),
                api.documentsRemindersGet(
                    workspace.id,
                    'items=0-4',
                    'upcoming',
                ),
            ]);
            return {
                data: [
                    ...overdue.data.list.map((r) => ({ late: true, r })),
                    ...upcoming.data.list.map((r) => ({ late: false, r })),
                ].slice(0, 5),
            };
        },
        [api, workspace],
        '@busypeople/app/pages/workspace/home:reminders',
    );
    // Who set the reminders the user didn't set themselves.
    const creators = useMembers(
        workspaces,
        workspace?.id,
        (data ?? []).flatMap(({ r }) =>
            r.created_by && r.created_by !== user?.id ? [r.created_by] : [],
        ),
    );
    return (
        <ListCard
            action={
                <Button asChild size="sm" variant="ghost">
                    <Link to="/reminders">{__('All reminders')}</Link>
                </Button>
            }
            empty={__('No reminder coming.')}
            loading={loading && !data}
            title={__('Reminders')}
        >
            {(data ?? []).map(({ late, r }) => {
                const { icon: Icon, kind } = reminderKind(r);
                const creator =
                    r.created_by && r.created_by !== user?.id
                        ? creators[r.created_by]
                        : null;
                // What it's about, else more of what it says.
                const about = kind ?? r.description;
                const title =
                    r.note ||
                    (r.source === 'chat' ? (
                        __('About a message')
                    ) : r.document ? (
                        <DocumentName id={r.document} name={r.document_name} />
                    ) : (
                        __('Reminder')
                    ));
                return (
                    <Row
                        key={r.id}
                        note={DateTime.fromISO(r.due_at)
                            .setZone(zone)
                            .setLocale(locale.luxonCode)
                            .toLocaleString({
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                month: 'short',
                            })}
                        noteTone={late ? 'late' : undefined}
                        to={
                            // An older server only lists reminders: straight
                            // to what it's about.
                            hasReminderDetails(r)
                                ? `/reminders/${r.id}`
                                : reminderPath(r)
                        }
                    >
                        <span className={cn('flex', 'gap-2', 'items-start')}>
                            <Icon
                                aria-hidden
                                className={cn(
                                    'mt-0.5',
                                    'shrink-0',
                                    'size-4',
                                    'text-muted-foreground',
                                )}
                            />
                            <span className={cn('flex-col', 'flex', 'min-w-0')}>
                                <span className={cn('truncate')}>{title}</span>
                                {(about || creator) && (
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                            'truncate',
                                        )}
                                    >
                                        {!creator
                                            ? about
                                            : about
                                              ? __(
                                                    '%s · from %s',
                                                    about,
                                                    displayName(creator),
                                                )
                                              : __p(
                                                    'reminder',
                                                    'From %s',
                                                    displayName(creator),
                                                )}
                                    </span>
                                )}
                            </span>
                        </span>
                    </Row>
                );
            })}
        </ListCard>
    );
}

/** The workspace's members, the newest first, with a way to write them. */
export function TeamCard({
    description,
    title,
}: {
    description?: string;
    title?: string;
}) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const displayName = useMemberDisplayName();
    // The members page is the admins'.
    const isAdmin = useIsWorkspaceAdmin();
    // Bumped to read the members again.
    const [round, setRound] = React.useState(0);
    const { data, loading } = useAPIQuery(
        () =>
            workspace
                ? api.workspacesMembersGet(
                      workspace.id,
                      'items=0-6',
                      undefined,
                      undefined,
                      undefined,
                      'joined',
                      undefined,
                      undefined,
                      undefined,
                      undefined,
                      // People only: bots aren't team mates.
                      'person',
                      undefined,
                      user ? [user.id] : undefined,
                  )
                : Promise.resolve({ data: null }),
        [api, round, user, workspace],
        '@busypeople/app/pages/workspace/home:team',
    );
    // A member shown erased: read again, so the card stays full.
    useMemberErased((erasedIn, erased) => {
        if (erasedIn !== workspace?.id) return;
        if (data?.list.some((m) => m.user_id === erased)) {
            setRound((r) => r + 1);
        }
    });
    const people = (data?.list ?? []).filter((m) => m.account === 'active');
    return (
        <ListCard
            action={
                isAdmin ? (
                    <Button asChild size="sm" variant="ghost">
                        <Link to="/workspace/members">{__('Everyone')}</Link>
                    </Button>
                ) : undefined
            }
            description={
                description ??
                __('Hover someone to see their time and when you’re both free')
            }
            empty={__('You’re the first one here.')}
            loading={loading && !data}
            title={title ?? __('Your team')}
        >
            {people.map((m) => (
                <li
                    className={cn('flex', 'gap-2', 'items-center', 'py-1')}
                    key={m.user_id}
                >
                    {/* Hovered: their card (their time, when you're both
                        free, a message). */}
                    <UserHoverCard
                        api={api}
                        id={m.user_id}
                        workspaceId={workspace?.id ?? ''}
                    >
                        <span
                            className={cn(
                                'cursor-pointer',
                                'flex',
                                'flex-1',
                                'gap-2',
                                'items-center',
                                'min-w-0',
                            )}
                        >
                            <UserAvatar
                                api={api}
                                id={m.user_id}
                                presence
                                size="sm"
                                workspaceId={workspace?.id ?? ''}
                            />
                            <span
                                className={cn('min-w-0', 'text-sm', 'truncate')}
                            >
                                {displayName(m)}
                            </span>
                        </span>
                    </UserHoverCard>
                    <Button asChild size="sm" variant="outline">
                        <Link
                            to={`/chats/with/${encodeURIComponent(m.user_id)}`}
                        >
                            {__('Message')}
                        </Link>
                    </Button>
                </li>
            ))}
        </ListCard>
    );
}
