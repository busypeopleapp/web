import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { documentPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import { NewReminderDialog } from '@busypeople/app/pages/workspace/reminders/new-reminder-dialog';
import { useReminderKind } from '@busypeople/app/pages/workspace/reminders/use-reminder-kind';
import { useTodoDone } from '@busypeople/app/pages/workspace/reminders/use-todo-done';
import { blockHash } from '@busypeople/lib/documents/blocks';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isConflictError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import type { DocumentsReminderOutput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@busypeople/ui/components/tabs';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import { User } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRemindersVersion from '@busypeople/ui/hooks/reminders/use-version';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { BellPlus, BellOff, CircleCheck, RotateCcw, X } from 'lucide-react';
import { DateTime } from 'luxon';
import { toast } from 'sonner';

type Reminder = DocumentsReminderOutput;

/** The tabs: the server's states, and the reminders set for others. */
const TABS = ['overdue', 'upcoming', 'done', 'others'] as const;

/** How long a reminder leaving the list takes to fold away (ms). */
const LEAVE_MS = 300;
type Tab = (typeof TABS)[number];

/** How many reminders are read at once. */
const PAGE_SIZE = 50;

/**
 * Where a reminder opens: its chat at its message, or its page at its
 * block (the top when none).
 */
function reminderPath(reminder: Reminder): string {
    if (reminder.source === 'chat' && reminder.chat) {
        return reminder.message
            ? `/chats/${reminder.chat}?message=${reminder.message}`
            : `/chats/${reminder.chat}`;
    }
    return reminder.document
        ? `${documentPath(reminder.document)}${blockHash(reminder.block)}`
        : '/reminders';
}

/** What opens a reminder, a link; just its text when there's nothing to open. */
function ReminderLink({
    children,
    className,
    to,
}: {
    children: ReactNode;
    className: string;
    to: null | string;
}) {
    return to ? (
        <Link className={className} to={to}>
            {children}
        </Link>
    ) : (
        <div className={className}>{children}</div>
    );
}

/** A chat reminder's chat: its name, or the other person of a direct chat. */
function ChatName({ reminder }: { reminder: Reminder }) {
    const { __ } = useI18N();
    const { chats } = useChats();
    const { workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    if (reminder.chat_name) return reminder.chat_name;
    const peer = reminder.chat ? chats.get(reminder.chat)?.peer : null;
    return peer ? (
        <User api={workspacesApi} id={peer} workspaceId={workspace?.id ?? ''} />
    ) : (
        __('A direct chat')
    );
}

/** A member's name, inline. */
function MemberName({ id }: { id: string }) {
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    return <User api={api} id={id} workspaceId={workspace?.id ?? ''} />;
}

/** A small icon button, said by its tooltip. */
function IconAction({
    children,
    label,
    onClick,
}: {
    children: ReactNode;
    label: string;
    onClick: () => void;
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    aria-label={label}
                    size="icon-sm"
                    variant="ghost"
                    onClick={onClick}
                >
                    {children}
                </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
}

/**
 * The user's reminders, wherever set (dates in pages, their to-dos'
 * dates, chats): overdue first (past due, not done), then upcoming and
 * done; and the ones they set for others, to cancel before they're sent.
 * Each opens its page at its block, or its chat at its message. Read
 * again when the server says they changed.
 */
const Reminders = () => {
    const { __, __p, locale } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: reminders listed, not set, done or cancelled.
    const { readOnly } = useWorkspaceState();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const zone = useTimeZone();
    const version = useRemindersVersion();
    const reminderKind = useReminderKind();
    const todoDone = useTodoDone(reminderPath);
    const [params, setParams] = useSearchParams();
    const tab: Tab = TABS.includes(params.get('state') as Tab)
        ? (params.get('state') as Tab)
        : 'overdue';
    const workspaceId = workspace?.id ?? '';
    const list = useAPIQueryPaginated(
        (range) =>
            tab === 'others'
                ? api.documentsRemindersOthersGet(workspaceId, range)
                : api.documentsRemindersGet(workspaceId, range, tab),
        PAGE_SIZE,
        [api, tab, version, workspaceId],
        '@busypeople/app/pages/workspace/reminders:list',
    );
    const logger = getLogger('@busypeople/app/pages/workspace/reminders');

    // The list as shown: the last one read, kept while it's read again (a
    // change anywhere reads it again), so it doesn't blink. Those no
    // longer in it, or done, undone, turned off or cancelled here, fold
    // away (`leaving`) before they go.
    const [shown, setShown] = useState<{ items: Reminder[]; tab: Tab }>({
        items: [],
        tab,
    });
    const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
    const shownRef = useRef(shown);
    const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
    useEffect(() => {
        shownRef.current = shown;
    });
    useEffect(() => {
        const pending = timers.current;
        return () => pending.forEach(clearTimeout);
    }, []);

    const leave = (ids: string[]) => {
        if (!ids.length) return;
        setLeaving((current) => new Set([...current, ...ids]));
        const timer = setTimeout(() => {
            timers.current.delete(timer);
            const out = new Set(ids);
            setShown((current) => ({
                ...current,
                items: current.items.filter((r) => !out.has(r.id)),
            }));
            setLeaving((current) => {
                const next = new Set(current);
                ids.forEach((id) => next.delete(id));
                return next;
            });
        }, LEAVE_MS);
        timers.current.add(timer);
    };

    const lastRead = useRef<null | Reminder[]>(null);
    useEffect(() => {
        // Still being read: the last list stays.
        if (list.loading && !list.items.length) return;
        if (lastRead.current === list.items) return;
        lastRead.current = list.items;
        const before = shownRef.current;
        if (before.tab !== tab) {
            setShown({ items: list.items, tab });
            setLeaving(new Set());
            return;
        }
        // Those gone from the list fold away where they were.
        const now = new Set(list.items.map((r) => r.id));
        const items = [...list.items];
        const dropped: string[] = [];
        before.items.forEach((r, index) => {
            if (now.has(r.id)) return;
            items.splice(Math.min(index, items.length), 0, r);
            dropped.push(r.id);
        });
        setShown({ items, tab });
        leave(dropped.filter((id) => !leaving.has(id)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [list.items, list.loading, tab]);

    // A reminder set by hand, without a chat.
    const [creating, setCreating] = useState(false);
    useCompactPage({
        actions: readOnly
            ? []
            : [
                  {
                      icon: BellPlus,
                      label: __('Set a reminder'),
                      onClick: () => setCreating(true),
                  },
              ],
        description: __('What you asked to be reminded of, and when.'),
        title: __('My reminders'),
    });

    const hide = (reminder: Reminder) => leave([reminder.id]);

    /** Says why a change failed. */
    const failed = (err: unknown) => {
        logger.debug('failed to change a reminder', describeError(err));
        toast.error(
            isNotFoundError(err)
                ? __('This reminder no longer exists.')
                : isConflictError(err)
                  ? __('This reminder was already sent.')
                  : __('The reminder could not be changed.'),
        );
    };

    const patch = async (
        reminder: Reminder,
        input: { disabled?: boolean; done?: boolean },
        said: string,
        undo: { disabled?: boolean; done?: boolean },
    ) => {
        try {
            await api.documentsRemindersReminderIdPatch(
                workspaceId,
                reminder.id,
                input,
            );
            hide(reminder);
            toast.success(said, {
                action: {
                    label: __('Undo'),
                    onClick: () =>
                        void api
                            .documentsRemindersReminderIdPatch(
                                workspaceId,
                                reminder.id,
                                undo,
                            )
                            .catch(failed),
                },
            });
        } catch (err) {
            failed(err);
        }
    };

    /** Done or not: a to-do's by its to-do, others here. */
    const setDone = (reminder: Reminder, done: boolean) =>
        reminder.source === 'todo'
            ? void todoDone(reminder, done)
            : void patch(
                  reminder,
                  { done },
                  done ? __('Marked as done.') : __('Marked as not done.'),
                  { done: !done },
              );

    const cancel = async (reminder: Reminder) => {
        try {
            await api.documentsRemindersReminderIdDelete(
                workspaceId,
                reminder.id,
            );
            hide(reminder);
            toast.success(__('Reminder cancelled.'));
        } catch (err) {
            logger.debug('failed to cancel a reminder', describeError(err));
            toast.error(
                isNotFoundError(err)
                    ? __('This reminder was already sent.')
                    : __('The reminder could not be cancelled.'),
            );
        }
    };

    const luxon = locale?.luxonCode ?? 'en-US';
    const at = (iso: null | string) =>
        iso
            ? DateTime.fromISO(iso)
                  .setZone(zone)
                  .setLocale(luxon)
                  .toLocaleString(DateTime.DATETIME_MED_WITH_WEEKDAY)
            : '';

    const tabLabels: Record<Tab, string> = {
        done: __p('reminders', 'Done'),
        others: __p('reminders', 'Set for others'),
        overdue: __p('reminders', 'Overdue'),
        upcoming: __p('reminders', 'Upcoming'),
    };
    const empty: Record<Tab, string> = {
        done: __('No reminder done yet.'),
        others: __(
            'You haven’t set reminders for others. Use “Set a reminder”, or /remind @someone in a chat.',
        ),
        overdue: __('Nothing overdue.'),
        upcoming: __(
            'No upcoming reminder. Use “Set a reminder”, “Remind me” on a date in a page, or /remindme in a chat.',
        ),
    };
    // Another tab's, until this one is read.
    const items = shown.tab === tab ? shown.items : [];
    const reading = shown.tab !== tab || (list.loading && !items.length);

    return (
        <div
            className={cn('flex', 'flex-1', 'flex-col')}
            data-slot="docs-reminders"
        >
            <section className={cn('flex', 'flex-col', 'gap-4')}>
                <Tabs
                    value={tab}
                    onValueChange={(next) => {
                        setParams(next === 'overdue' ? {} : { state: next }, {
                            replace: true,
                        });
                    }}
                >
                    <TabsList>
                        {TABS.map((t) => (
                            <TabsTrigger key={t} value={t}>
                                {tabLabels[t]}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>

                {reading ? (
                    <Skeleton className={cn('h-24', 'w-full')} />
                ) : list.error && !items.length ? (
                    <p className={cn('text-destructive', 'text-sm')}>
                        {__('The reminders could not be loaded.')}
                    </p>
                ) : !items.length ? (
                    <p
                        className={cn(
                            'py-6',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {empty[tab]}
                    </p>
                ) : (
                    <ul
                        className={cn('border', 'divide-y', 'rounded-lg')}
                        data-slot="reminders-list"
                    >
                        {items.map((reminder) => {
                            const todo = reminder.source === 'todo';
                            const fromChat = reminder.source === 'chat';
                            // Set by hand: its note, nothing to open.
                            const noted = reminder.source === 'note';
                            // What it is about, said under its name.
                            const { icon: Icon, kind } = reminderKind(
                                reminder,
                                tab === 'others',
                            );
                            const overdue = tab === 'overdue';
                            const from =
                                tab !== 'others' &&
                                !!reminder.created_by &&
                                reminder.created_by !== user?.id
                                    ? reminder.created_by
                                    : null;
                            const out = leaving.has(reminder.id);
                            return (
                                <li
                                    aria-hidden={out || undefined}
                                    className={cn(
                                        // Folds away when it leaves.
                                        'duration-300',
                                        'ease-out',
                                        'grid',
                                        'transition-[grid-template-rows,opacity]',

                                        out
                                            ? ['grid-rows-[0fr]', 'opacity-0']
                                            : 'grid-rows-[1fr]',
                                        overdue && 'bg-destructive/5',
                                        overdue && 'border-l-4',
                                        overdue && 'border-l-destructive',
                                    )}
                                    data-leaving={out || undefined}
                                    data-overdue={overdue || undefined}
                                    data-slot="reminder"
                                    data-source={reminder.source}
                                    inert={out}
                                    key={reminder.id}
                                >
                                    <div
                                        className={cn(
                                            'min-h-0',
                                            'overflow-hidden',
                                        )}
                                    >
                                        <div
                                            className={cn(
                                                'flex',
                                                'gap-3',
                                                'items-center',
                                                'px-4',
                                                'py-3',
                                            )}
                                        >
                                            <Icon
                                                aria-hidden
                                                className={cn(
                                                    'shrink-0',
                                                    'size-4',

                                                    overdue
                                                        ? 'text-destructive'
                                                        : 'text-muted-foreground',
                                                )}
                                            />
                                            <ReminderLink
                                                className={cn(
                                                    'flex',
                                                    'flex-1',
                                                    'flex-col',
                                                    'min-w-0',
                                                )}
                                                to={
                                                    noted
                                                        ? null
                                                        : reminderPath(reminder)
                                                }
                                            >
                                                <span
                                                    className={cn(
                                                        'font-medium',
                                                        'hover:underline',
                                                        'text-sm',
                                                        'truncate',
                                                        'underline-offset-4',
                                                    )}
                                                >
                                                    {noted ? (
                                                        reminder.note
                                                    ) : fromChat ? (
                                                        <ChatName
                                                            reminder={reminder}
                                                        />
                                                    ) : (
                                                        reminder.document_name ||
                                                        __('Untitled')
                                                    )}
                                                </span>
                                                {fromChat &&
                                                    (reminder.note ||
                                                        reminder.message) && (
                                                        <span
                                                            className={cn(
                                                                'line-clamp-2',
                                                                'text-sm',
                                                            )}
                                                        >
                                                            {reminder.note ||
                                                                __(
                                                                    'About a message',
                                                                )}
                                                        </span>
                                                    )}
                                                <span
                                                    className={cn(
                                                        'text-muted-foreground',
                                                        'text-xs',
                                                    )}
                                                    data-slot="reminder-kind"
                                                >
                                                    {kind}
                                                </span>
                                                <span
                                                    className={cn(
                                                        'text-muted-foreground',
                                                        'text-xs',
                                                    )}
                                                >
                                                    {tab === 'others' && (
                                                        <>
                                                            {__('For')}{' '}
                                                            <MemberName
                                                                id={
                                                                    reminder.user
                                                                }
                                                            />
                                                            {' · '}
                                                        </>
                                                    )}
                                                    {from && (
                                                        <>
                                                            {__p(
                                                                'reminder',
                                                                'From',
                                                            )}{' '}
                                                            <MemberName
                                                                id={from}
                                                            />
                                                            {' · '}
                                                        </>
                                                    )}
                                                    {overdue ? (
                                                        <span
                                                            className={cn(
                                                                'font-medium',
                                                                'text-destructive',
                                                            )}
                                                        >
                                                            <RelativeTime
                                                                at={
                                                                    reminder.due_at
                                                                }
                                                                focusable={
                                                                    false
                                                                }
                                                                sentence={(
                                                                    ago,
                                                                ) =>
                                                                    __p(
                                                                        'reminder',
                                                                        'Due %s',
                                                                        ago,
                                                                    )
                                                                }
                                                            />
                                                        </span>
                                                    ) : tab === 'done' ? (
                                                        __(
                                                            'Done %s',
                                                            at(
                                                                reminder.done_at,
                                                            ),
                                                        )
                                                    ) : tab === 'others' &&
                                                      reminder.sent ? (
                                                        __(
                                                            'Sent %s',
                                                            at(
                                                                reminder.sent_at,
                                                            ),
                                                        )
                                                    ) : (
                                                        at(reminder.due_at)
                                                    )}
                                                </span>
                                            </ReminderLink>
                                            {!readOnly && (
                                                <div
                                                    className={cn(
                                                        'flex',
                                                        'gap-1',
                                                        'items-center',
                                                        'shrink-0',
                                                    )}
                                                >
                                                    {tab === 'upcoming' &&
                                                        !todo &&
                                                        !reminder.sent && (
                                                            <IconAction
                                                                label={__(
                                                                    'Don’t remind me',
                                                                )}
                                                                onClick={() =>
                                                                    void patch(
                                                                        reminder,
                                                                        {
                                                                            disabled: true,
                                                                        },
                                                                        __(
                                                                            'You won’t be reminded.',
                                                                        ),
                                                                        {
                                                                            disabled: false,
                                                                        },
                                                                    )
                                                                }
                                                            >
                                                                <BellOff />
                                                            </IconAction>
                                                        )}
                                                    {(tab === 'overdue' ||
                                                        tab === 'upcoming') && (
                                                        <IconAction
                                                            label={
                                                                todo
                                                                    ? __(
                                                                          'Mark as done (checks the to-do)',
                                                                      )
                                                                    : __(
                                                                          'Mark as done',
                                                                      )
                                                            }
                                                            onClick={() =>
                                                                setDone(
                                                                    reminder,
                                                                    true,
                                                                )
                                                            }
                                                        >
                                                            <CircleCheck />
                                                        </IconAction>
                                                    )}
                                                    {tab === 'done' && (
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() =>
                                                                setDone(
                                                                    reminder,
                                                                    false,
                                                                )
                                                            }
                                                        >
                                                            <RotateCcw />
                                                            {__(
                                                                'Mark as not done',
                                                            )}
                                                        </Button>
                                                    )}
                                                    {tab === 'others' &&
                                                        !reminder.sent && (
                                                            <IconAction
                                                                label={__(
                                                                    'Cancel this reminder',
                                                                )}
                                                                onClick={() =>
                                                                    void cancel(
                                                                        reminder,
                                                                    )
                                                                }
                                                            >
                                                                <X />
                                                            </IconAction>
                                                        )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                        {/* Anew on each reset, to be watched again: not the
                            list, whose rows fold away across reads. */}
                        <li
                            aria-hidden
                            key={list.resetKey}
                            ref={list.sentinelRef}
                        />
                    </ul>
                )}
            </section>
            <NewReminderDialog
                open={creating}
                onOpenChange={setCreating}
                // Shown where it lands: upcoming, or set for others.
                onSet={(forOther) =>
                    setParams(
                        (p) => {
                            p.set('state', forOther ? 'others' : 'upcoming');
                            return p;
                        },
                        { replace: true },
                    )
                }
            />
        </div>
    );
};

export default Reminders;
