import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
    Link,
    useLocation,
    useNavigate,
    useParams,
    useSearchParams,
} from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { ReminderDialog } from '@busypeople/app/pages/workspace/reminders/new-reminder-dialog';
import { reminderPath } from '@busypeople/app/pages/workspace/reminders/path';
import { useReminderKind } from '@busypeople/app/pages/workspace/reminders/use-reminder-kind';
import { useTodoDone } from '@busypeople/app/pages/workspace/reminders/use-todo-done';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isConflictError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import { isLastPage } from '@busypeople/lib/http/content-range';
import {
    hasReminderDetails,
    reminderPermissions,
} from '@busypeople/lib/reminders/rules';
import type { DocumentsReminderOutput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import {
    DocumentName,
    ReminderDetails,
} from '@busypeople/ui/components/reminder-details';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@busypeople/ui/components/tabs';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import { User } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRemindersVersion, {
    rereadReminders,
} from '@busypeople/ui/hooks/reminders/use-version';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Bell,
    BellPlus,
    BellOff,
    ChevronRight,
    CircleCheck,
    RotateCcw,
    X,
} from 'lucide-react';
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

/** Those without a notification are read whole: how many at once, and calls. */
const OFF_PAGE_SIZE = 100;
const OFF_MAX_PAGES = 10;

/** Where a reminder is in the page: its row, or the closed section it's in. */
function placeOf(id: string): HTMLElement | null {
    return (
        document.querySelector<HTMLElement>(
            `[data-reminder="${CSS.escape(id)}"]`,
        ) ??
        document.querySelector<HTMLElement>(
            '[data-slot="reminders-off-toggle"]',
        )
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
 * Each opens over the list, at an address of its own
 * (`/reminders/<id>`). Read again when the server says they changed.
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
    // Changed here: read again without waiting for the server to say so.
    const [edits, setEdits] = useState(0);
    // Those to come without a notification: the server leaves them out of
    // the upcoming ones. Read with the first page, for the next ones too.
    const offRef = useRef<Reminder[]>([]);
    const readOff = async () => {
        const off: Reminder[] = [];
        for (let page = 0; page < OFF_MAX_PAGES; page++) {
            const from = page * OFF_PAGE_SIZE;
            const res = await api.documentsRemindersGet(
                workspaceId,
                `items=${from}-${from + OFF_PAGE_SIZE - 1}`,
                'disabled',
            );
            off.push(...res.data.list);
            if (isLastPage(res, res.data.list.length, OFF_PAGE_SIZE)) break;
        }
        const now = Date.now();
        return off.filter((r) => !r.done && Date.parse(r.due_at) > now);
    };
    const list = useAPIQueryPaginated(
        async (range) => {
            if (tab === 'others') {
                return api.documentsRemindersOthersGet(workspaceId, range);
            }
            if (tab !== 'upcoming') {
                return api.documentsRemindersGet(workspaceId, range, tab);
            }
            const [res, off] = await Promise.all([
                api.documentsRemindersGet(workspaceId, range, tab),
                range.startsWith('items=0-') ? readOff() : offRef.current,
            ]);
            offRef.current = off;
            return { ...res, data: { ...res.data, off } };
        },
        PAGE_SIZE,
        [api, /* effect dep */ edits, tab, version, workspaceId],
        '@busypeople/app/pages/workspace/reminders:list',
    );
    const logger = getLogger('@busypeople/app/pages/workspace/reminders');
    // Those without a notification after them: in a section of their own.
    const { data: lastPage, items: listItems } = list;
    const read = useMemo(() => {
        const off = (lastPage as null | { off?: Reminder[] })?.off;
        if (!off?.length) return listItems;
        const known = new Set(listItems.map((r) => r.id));
        return [...listItems, ...off.filter((r) => !known.has(r.id))];
    }, [lastPage, listItems]);

    // The list as shown: the last one read, kept while it's read again (a
    // change anywhere reads it again), so it doesn't blink. Those no
    // longer in it, or done, undone or cancelled here, fold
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
        if (list.loading && !read.length) return;
        if (lastRead.current === read) return;
        lastRead.current = read;
        const before = shownRef.current;
        if (before.tab !== tab) {
            setShown({ items: read, tab });
            setLeaving(new Set());
            return;
        }
        // Those gone from the list fold away where they were.
        const now = new Set(read.map((r) => r.id));
        const items = [...read];
        const dropped: string[] = [];
        before.items.forEach((r, index) => {
            if (now.has(r.id)) return;
            items.splice(Math.min(index, items.length), 0, r);
            dropped.push(r.id);
        });
        setShown({ items, tab });
        leave(dropped.filter((id) => !leaving.has(id)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [list.loading, read, tab]);

    // The reminder opened: as listed at first, then as the server says. An
    // older server only lists them.
    const { reminderId = null } = useParams();
    const navigate = useNavigate();
    const { search, state } = useLocation();
    const { chats, ready: chatsReady } = useChats();
    const listed = shown.items.find((r) => r.id === reminderId) ?? null;
    const listedOnly = !!listed && !hasReminderDetails(listed);
    const one = useAPIQuery(
        () =>
            reminderId && workspaceId && !listedOnly
                ? api.documentsRemindersReminderIdGet(workspaceId, reminderId)
                : Promise.resolve({ data: null }),
        [
            api,
            /* effect dep */ edits,
            listedOnly,
            reminderId,
            /* effect dep */ version,
            workspaceId,
        ],
        '@busypeople/app/pages/workspace/reminders:one',
    );
    const gone = !!one.error && isNotFoundError(one.error);
    const opened = gone
        ? null
        : one.data?.id === reminderId
          ? one.data
          : listed;
    const [editing, setEditing] = useState(false);
    // The dialog's title and text stay while it fades away.
    const [lastOpened, setLastOpened] = useState(opened);
    if (reminderId && opened !== lastOpened) setLastOpened(opened);
    const openedChat = opened?.chat ? chats.get(opened.chat) : undefined;

    /** Back to the list, where it was opened from it. */
    const closeDetails = () => {
        if ((state as null | { fromList?: boolean })?.fromList) {
            void navigate(-1);
        } else {
            void navigate(
                { pathname: '/reminders', search },
                { replace: true },
            );
        }
    };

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
        // Its page, task or chat no longer seen: the list and the badge too.
        if (isNotFoundError(err)) rereadReminders();
        toast.error(
            isNotFoundError(err)
                ? __('This reminder is no longer available.')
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
            // Without a notification, it stays where it is.
            if (input.disabled === undefined) hide(reminder);
            setEdits((n) => n + 1);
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
                            .then(() => setEdits((n) => n + 1))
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

    // One turned off or on changes places, with the button that did it: the
    // focus follows it, unless it went elsewhere meanwhile.
    const moved = useRef<null | { disabled: boolean; id: string }>(null);
    useEffect(() => {
        const to = moved.current;
        const now = shown.items.find((r) => r.id === to?.id);
        if (!to || now?.disabled !== to.disabled) return;
        moved.current = null;
        if (document.activeElement === document.body) placeOf(to.id)?.focus();
    }, [shown]);

    /** With its notification or without: listed either way. */
    const setDisabled = (reminder: Reminder, disabled: boolean) => {
        moved.current = { disabled, id: reminder.id };
        void patch(
            reminder,
            { disabled },
            disabled
                ? __('You won’t be reminded.')
                : __('You will be reminded.'),
            { disabled: !disabled },
        );
    };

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
    const all = shown.tab === tab ? shown.items : [];
    const isOff = (r: Reminder) => tab === 'upcoming' && r.disabled;
    const items = all.filter((r) => !isOff(r));
    const off = all.filter(isOff);
    const reading = shown.tab !== tab || (list.loading && !all.length);

    const row = (reminder: Reminder) => {
        const todo = reminder.source === 'todo';
        const fromChat = reminder.source === 'chat';
        // What it is about, said under its name.
        const { icon: Icon, kind } = reminderKind(reminder, tab === 'others');
        const overdue = tab === 'overdue';
        const from =
            tab !== 'others' &&
            !!reminder.created_by &&
            reminder.created_by !== user?.id
                ? reminder.created_by
                : null;
        const out = leaving.has(reminder.id);
        const can = reminderPermissions(reminder, user?.id);
        return (
            <li
                aria-hidden={out || undefined}
                className={cn(
                    // Folds away when it leaves.
                    'duration-300',
                    'ease-out',
                    'grid',
                    'transition-[grid-template-rows,opacity]',

                    out ? ['grid-rows-[0fr]', 'opacity-0'] : 'grid-rows-[1fr]',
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
                <div className={cn('min-h-0', 'overflow-hidden')}>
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
                        <Link
                            className={cn(
                                'flex',
                                'flex-1',
                                'flex-col',
                                'focus-visible:outline-none',
                                'focus-visible:ring-2',
                                'focus-visible:ring-ring',
                                'min-w-0',
                                'rounded-xs',
                            )}
                            data-reminder={reminder.id}
                            state={{ fromList: true }}
                            to={{
                                pathname: `/reminders/${reminder.id}`,
                                search,
                            }}
                        >
                            <span
                                className={cn(
                                    'font-medium',
                                    'hover:underline',
                                    'text-sm',
                                    'truncate',
                                    'underline-offset-4',
                                )}
                                data-slot="reminder-title"
                            >
                                {reminder.note ||
                                    (fromChat ? (
                                        <ChatName reminder={reminder} />
                                    ) : (
                                        reminder.document && (
                                            <DocumentName
                                                id={reminder.document}
                                                name={reminder.document_name}
                                            />
                                        )
                                    ))}
                            </span>
                            {reminder.description && (
                                <span
                                    className={cn(
                                        'line-clamp-2',
                                        'text-sm',
                                        'wrap-anywhere',
                                    )}
                                    data-slot="reminder-description"
                                >
                                    {reminder.description}
                                </span>
                            )}
                            {kind && (
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                    data-slot="reminder-kind"
                                >
                                    {kind}
                                </span>
                            )}
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {tab === 'others' && (
                                    <>
                                        {__('For')}{' '}
                                        <MemberName id={reminder.user} />
                                        {' · '}
                                    </>
                                )}
                                {from && (
                                    <>
                                        {__p('reminder', 'From')}{' '}
                                        <MemberName id={from} />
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
                                            at={reminder.due_at}
                                            focusable={false}
                                            sentence={(ago) =>
                                                __p('reminder', 'Due %s', ago)
                                            }
                                        />
                                    </span>
                                ) : tab === 'done' ? (
                                    __('Done %s', at(reminder.done_at))
                                ) : tab === 'others' && reminder.sent ? (
                                    __('Sent %s', at(reminder.sent_at))
                                ) : (
                                    at(reminder.due_at)
                                )}
                            </span>
                        </Link>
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
                                    (can.disable || can.enable) && (
                                        <IconAction
                                            label={
                                                can.enable
                                                    ? __('Remind me')
                                                    : __('Don’t remind me')
                                            }
                                            onClick={() =>
                                                setDisabled(
                                                    reminder,
                                                    can.disable,
                                                )
                                            }
                                        >
                                            {can.enable ? (
                                                <Bell />
                                            ) : (
                                                <BellOff />
                                            )}
                                        </IconAction>
                                    )}
                                {(tab === 'overdue' || tab === 'upcoming') && (
                                    <IconAction
                                        label={
                                            todo
                                                ? __(
                                                      'Mark as done (checks the to-do)',
                                                  )
                                                : __('Mark as done')
                                        }
                                        onClick={() => setDone(reminder, true)}
                                    >
                                        <CircleCheck />
                                    </IconAction>
                                )}
                                {tab === 'done' && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setDone(reminder, false)}
                                    >
                                        <RotateCcw />
                                        {__('Mark as not done')}
                                    </Button>
                                )}
                                {tab === 'others' && !reminder.sent && (
                                    <IconAction
                                        label={__('Cancel this reminder')}
                                        onClick={() => void cancel(reminder)}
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
    };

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
                    <TabsList
                        // Wider than a small phone: scrolls on its own.
                        className={cn(
                            'justify-start',
                            'max-w-full',
                            'overflow-x-auto',
                        )}
                    >
                        {TABS.map((t) => (
                            <TabsTrigger key={t} value={t}>
                                {tabLabels[t]}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>

                {reading ? (
                    <Skeleton className={cn('h-24', 'w-full')} />
                ) : list.error && !all.length ? (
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
                        {items.map(row)}
                        {/* Anew on each reset, to be watched again: not the
                            list, whose rows fold away across reads. */}
                        <li
                            aria-hidden
                            key={list.resetKey}
                            ref={list.sentinelRef}
                        />
                    </ul>
                )}

                {!reading && !!off.length && (
                    <Collapsible
                        className={cn('flex', 'flex-col', 'gap-2')}
                        data-slot="reminders-off"
                    >
                        <CollapsibleTrigger asChild>
                            <Button
                                className={cn('group', 'self-start')}
                                data-slot="reminders-off-toggle"
                                size="sm"
                                variant="ghost"
                            >
                                <ChevronRight
                                    className={cn(
                                        'group-data-[state=open]:rotate-90',
                                        'transition-transform',
                                    )}
                                />
                                {__('Without notification (%d)', off.length)}
                            </Button>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                            <ul
                                className={cn(
                                    'border',
                                    'divide-y',
                                    'rounded-lg',
                                )}
                            >
                                {off.map(row)}
                            </ul>
                        </CollapsibleContent>
                    </Collapsible>
                )}
            </section>
            <ReminderDialog
                open={creating}
                onOpenChange={setCreating}
                // Shown where it lands: upcoming, or set for others.
                onSaved={(forOther) => {
                    setEdits((n) => n + 1);
                    setParams(
                        (p) => {
                            p.set('state', forOther ? 'others' : 'upcoming');
                            return p;
                        },
                        { replace: true },
                    );
                }}
            />
            <ReminderDetails
                error={!one.error || opened ? null : gone ? 'gone' : 'failed'}
                open={!!reminderId && !editing}
                reminder={reminderId ? opened : lastOpened}
                // Back on its row: the edit form may have been in between.
                onCloseAutoFocus={(event) => {
                    const row = placeOf(lastOpened?.id ?? '');
                    if (!editing && !row) return;
                    event.preventDefault();
                    if (!editing) row?.focus();
                }}
                onDisable={(reminder) => setDisabled(reminder, true)}
                onDone={(reminder) => {
                    // Done on the to-do's page: it leads there.
                    if (reminder.source !== 'todo') closeDetails();
                    setDone(reminder, true);
                }}
                onEdit={() => setEditing(true)}
                onEnable={(reminder) => setDisabled(reminder, false)}
                onOpenChange={(open) => {
                    if (!open) closeDetails();
                }}
            />
            {/* Once its chat is known: a private one's has no text. */}
            {editing && opened && (!opened.chat || chatsReady) && (
                <ReminderDialog
                    key={opened.id}
                    open
                    reminder={opened}
                    withoutText={openedChat?.visibility === 'private'}
                    onOpenChange={setEditing}
                    onSaved={() => setEdits((n) => n + 1)}
                />
            )}
        </div>
    );
};

export default Reminders;
