import { type ReactNode, useEffect, useMemo, useState } from 'react';

import { canQuoteMessage } from '@busypeople/lib/chats/quotable';
import { describeError } from '@busypeople/lib/error/describe';
import {
    type ChatsSearchResultOutput,
    type DocumentsSearchResultOutput,
    DocumentsSearchResultOutputProfileEnum,
} from '@busypeople/server/client/api';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { Input } from '@busypeople/ui/components/input';
import useAPI from '@busypeople/ui/hooks/api/use';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useCalendarEvents from '@busypeople/ui/hooks/calendars/use-calendar-events';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CalendarDays, FileText, MessageSquare } from 'lucide-react';
import { DateTime } from 'luxon';

/** How long the search waits for the typing to pause. */
const SEARCH_DELAY_MS = 250;

/** How many messages are offered. */
const MESSAGES_SHOWN = 8;

/** How many pages are offered. */
const PAGES_SHOWN = 8;

/** How many events are offered. */
const EVENTS_SHOWN = 30;

const resultClass = cn(
    'cursor-pointer',
    'flex',
    'gap-3',
    'hover:bg-accent',
    'items-start',
    'px-3',
    'py-2',
    'rounded-md',
    'text-left',
    'text-sm',
    'w-full',
);

/** A list of results, or why there's none. */
function Results({
    children,
    empty,
    label,
}: {
    children: ReactNode[];
    empty: string;
    label: string;
}) {
    return children.length ? (
        <ul aria-label={label} className={cn('max-h-80', 'overflow-y-auto')}>
            {children}
        </ul>
    ) : (
        <p
            className={cn(
                'px-3',
                'py-6',
                'text-center',
                'text-muted-foreground',
                'text-sm',
            )}
        >
            {empty}
        </p>
    );
}

/**
 * Finds a chat message to quote: the workspace's messages matching the
 * words typed, those the user can read, never a private (end-to-end
 * encrypted) chat's.
 */
export function MessagePickerDialog({
    onOpenChange,
    onPick,
    open,
}: {
    onOpenChange: (open: boolean) => void;
    onPick: (picked: { chat: string; message: string }) => void;
    open: boolean;
}) {
    const { __, locale } = useI18N();
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { chats } = useChats();
    const { getLogger } = useLogger();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<ChatsSearchResultOutput[]>([]);
    const workspaceId = workspace?.id ?? '';

    useEffect(() => {
        const q = query.trim();
        if (!q || !workspaceId) {
            setResults([]);
            return;
        }
        let cancelled = false;
        const timer = window.setTimeout(() => {
            api.chatsSearchGet(
                workspaceId,
                q,
                undefined,
                undefined,
                undefined,
                undefined,
                'relevant',
                0,
                MESSAGES_SHOWN,
            )
                .then((res) => {
                    if (cancelled) return;
                    // Never a private chat's: its text stays in the chat.
                    setResults(
                        res.data.list.filter((m) =>
                            canQuoteMessage(
                                { kind: m.kind },
                                chats.get(m.chat),
                            ),
                        ),
                    );
                })
                .catch((err: unknown) => {
                    getLogger(
                        '@busypeople/ui/components/rich-text-editor-embed-pickers',
                    ).debug('messages not searched', describeError(err));
                });
        }, SEARCH_DELAY_MS);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [api, chats, getLogger, query, workspaceId]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-lg')}>
                <DialogHeader>
                    <DialogTitle>{__('Quote a message')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'Find the message by its words. Messages of private chats can’t be quoted.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <Input
                    aria-label={__('Search messages')}
                    autoFocus
                    placeholder={__('Search messages…')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />
                <Results
                    empty={
                        query.trim()
                            ? __('No message found.')
                            : __('Type a few words of the message.')
                    }
                    label={__('Messages found')}
                >
                    {results.map((m) => (
                        <li key={m.id}>
                            <button
                                className={resultClass}
                                type="button"
                                onClick={() => {
                                    onPick({ chat: m.chat, message: m.id });
                                    onOpenChange(false);
                                }}
                            >
                                <MessageSquare
                                    className={cn(
                                        'mt-0.5',
                                        'shrink-0',
                                        'size-4',
                                        'text-muted-foreground',
                                    )}
                                />
                                <span
                                    className={cn(
                                        'flex',
                                        'flex-col',
                                        'min-w-0',
                                    )}
                                >
                                    <span className={cn('line-clamp-2')}>
                                        {m.body || __('A message')}
                                    </span>
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {[
                                            chats.get(m.chat)?.name,
                                            m.created_at &&
                                                DateTime.fromISO(m.created_at)
                                                    .setLocale(
                                                        locale?.luxonCode ??
                                                            'en-US',
                                                    )
                                                    .toLocaleString(
                                                        DateTime.DATETIME_MED,
                                                    ),
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </span>
                                </span>
                            </button>
                        </li>
                    ))}
                </Results>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Finds a page to link to: the workspace's pages matching the words typed,
 * those the user can read (never a description or a comment).
 */
export function PagePickerDialog({
    onOpenChange,
    onPick,
    open,
}: {
    onOpenChange: (open: boolean) => void;
    onPick: (picked: { document: string }) => void;
    open: boolean;
}) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<DocumentsSearchResultOutput[]>([]);
    const workspaceId = workspace?.id ?? '';

    useEffect(() => {
        const q = query.trim();
        if (!q || !workspaceId) {
            setResults([]);
            return;
        }
        let cancelled = false;
        const timer = window.setTimeout(() => {
            api.documentsSearchGet(workspaceId, q, `items=0-${PAGES_SHOWN - 1}`)
                .then((res) => {
                    if (cancelled) return;
                    setResults(
                        res.data.list.filter(
                            (d) =>
                                d.profile ===
                                DocumentsSearchResultOutputProfileEnum.Page,
                        ),
                    );
                })
                .catch((err: unknown) => {
                    getLogger(
                        '@busypeople/ui/components/rich-text-editor-embed-pickers',
                    ).debug('pages not searched', describeError(err));
                });
        }, SEARCH_DELAY_MS);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [api, getLogger, query, workspaceId]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-lg')}>
                <DialogHeader>
                    <DialogTitle>{__('Link a page')}</DialogTitle>
                    <DialogDescription>
                        {__('Find the page by its name or its words.')}
                    </DialogDescription>
                </DialogHeader>
                <Input
                    aria-label={__('Search pages')}
                    autoFocus
                    placeholder={__('Search pages…')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />
                <Results
                    empty={
                        query.trim()
                            ? __('No page found.')
                            : __('Type a few words of the page.')
                    }
                    label={__('Pages found')}
                >
                    {results.map((d) => (
                        <li key={d.id}>
                            <button
                                className={resultClass}
                                type="button"
                                onClick={() => {
                                    onPick({ document: d.id });
                                    onOpenChange(false);
                                }}
                            >
                                <FileText
                                    className={cn(
                                        'mt-0.5',
                                        'shrink-0',
                                        'size-4',
                                        'text-muted-foreground',
                                    )}
                                />
                                <span className={cn('truncate')}>
                                    {d.name || __('Untitled')}
                                </span>
                            </button>
                        </li>
                    ))}
                </Results>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Finds a calendar event to show: those of the user's calendars from a
 * month ago to three months ahead, by title, the next ones first. A
 * recurring event's occurrence is picked on its own.
 */
export function EventPickerDialog({
    onOpenChange,
    onPick,
    open,
}: {
    onOpenChange: (open: boolean) => void;
    onPick: (picked: { event: string; occurrence: null | string }) => void;
    open: boolean;
}) {
    const { __, locale } = useI18N();
    const { calendars } = useCalendars();
    const [query, setQuery] = useState('');
    // Read once per opening: the range doesn't follow the clock.
    const range = useMemo(() => {
        const now = DateTime.now();
        return {
            from: now.minus({ months: 1 }).startOf('day').toISO() ?? '',
            now: now.toMillis(),
            to: now.plus({ months: 3 }).endOf('day').toISO() ?? '',
        };
    }, []);
    const ids = useMemo(() => calendars.map((c) => c.id), [calendars]);
    const { byCalendar, loading } = useCalendarEvents(
        ids,
        range.from,
        range.to,
    );

    const found = useMemo(() => {
        const q = query.trim().toLowerCase();
        const all = [...byCalendar.values()]
            .flat()
            .filter((o) => !o.busy && o.details)
            .filter(
                (o) => !q || (o.details?.title ?? '').toLowerCase().includes(q),
            );
        // The coming ones first, nearest first; then the past ones.
        const at = (o: (typeof all)[number]) =>
            DateTime.fromISO(o.start).toMillis();
        return all
            .sort((a, b) => {
                const pa = at(a) < range.now;
                const pb = at(b) < range.now;
                if (pa !== pb) return pa ? 1 : -1;
                return pa ? at(b) - at(a) : at(a) - at(b);
            })
            .slice(0, EVENTS_SHOWN);
    }, [byCalendar, query, range.now]);

    const luxon = locale?.luxonCode ?? 'en-US';
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-lg')}>
                <DialogHeader>
                    <DialogTitle>{__('Show an event')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'An event of your calendars, from a month ago to three months ahead.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <Input
                    aria-label={__('Search events')}
                    autoFocus
                    placeholder={__('Search events…')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />
                <Results
                    empty={loading ? __('Loading…') : __('No event found.')}
                    label={__('Events found')}
                >
                    {found.map((o) => (
                        <li key={`${o.event}:${o.start}`}>
                            <button
                                className={resultClass}
                                type="button"
                                onClick={() => {
                                    onPick({
                                        event: o.event,
                                        // A recurring event: this occurrence.
                                        occurrence: o.series
                                            ? (o.recurrence_id ?? o.start)
                                            : null,
                                    });
                                    onOpenChange(false);
                                }}
                            >
                                <CalendarDays
                                    className={cn(
                                        'mt-0.5',
                                        'shrink-0',
                                        'size-4',
                                        'text-muted-foreground',
                                    )}
                                />
                                <span
                                    className={cn(
                                        'flex',
                                        'flex-col',
                                        'min-w-0',
                                    )}
                                >
                                    <span className={cn('truncate')}>
                                        {o.details?.title ||
                                            __('Untitled event')}
                                    </span>
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {DateTime.fromISO(o.start)
                                            .setLocale(luxon)
                                            .toLocaleString(
                                                o.all_day
                                                    ? DateTime.DATE_MED_WITH_WEEKDAY
                                                    : DateTime.DATETIME_MED_WITH_WEEKDAY,
                                            )}
                                    </span>
                                </span>
                            </button>
                        </li>
                    ))}
                </Results>
            </DialogContent>
        </Dialog>
    );
}
