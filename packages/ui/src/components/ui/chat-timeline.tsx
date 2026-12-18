import * as React from 'react';
import {
    type StateSnapshot,
    Virtuoso,
    type VirtuosoHandle,
} from 'react-virtuoso';

import { sameDay, startsGroup } from '@busypeople/lib/chats/messages';
import type {
    IPendingMessage,
    ITimeline,
} from '@busypeople/lib/chats/timeline';
import { DateTime } from '@busypeople/lib/time/types';
import type { ChatsMessageOutput as Message } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ArrowDown, LoaderCircle } from 'lucide-react';

/** Index of the first row: rows loaded above go below it. */
const FIRST_INDEX = 1_000_000;

/**
 * Lists left lately, by `stateKey`: their row sizes and scroll position,
 * with their first row and row count to tell they still match.
 */
const saved = new Map<
    string,
    { count: number; first?: string; snapshot: StateSnapshot }
>();

type Row =
    | { date: string; key: string; kind: 'day' }
    | { header: boolean; key: string; kind: 'message'; message: Message }
    | { key: string; kind: 'new' }
    | { key: string; kind: 'pending'; pending: IPendingMessage };

interface IChatTimelineProps {
    /**
     * The user's read position when the chat was opened: a "New messages"
     * line goes above the first message of someone else after it.
     */
    lastReadOnOpen: number;
    /** A newer page is loading. */
    loadingNewer?: boolean;
    /** An older page is loading. */
    loadingOlder: boolean;
    /** The user's id. */
    me: string;
    /** Back to the latest messages, when they aren't loaded (a jump). */
    onJumpToLatest?: () => void;
    /** Loads newer messages (scrolled to the bottom, after a jump). */
    onLoadNewer?: () => void;
    /** Loads older messages (scrolled to the top). */
    onLoadOlder: () => void;
    /**
     * The user saw the chat up to a seq: the bottom is visible while the
     * page has the focus.
     */
    onRead: (seq: number) => void;
    /**
     * The latest seq of the chat when it differs from the last message
     * shown: messages not shown (a private chat's reactions) are read with
     * the rest.
     */
    readSeq?: number;
    /** Renders a message; `header` at the start of a group. */
    renderMessage: (message: Message, header: boolean) => React.ReactNode;
    /** Renders a message being sent. */
    renderPending: (message: IPendingMessage) => React.ReactNode;
    /** Said above the first message ("This is the start of the chat."). */
    start?: string;
    /**
     * Names the list (a chat, a thread): coming back to it shows it where
     * it was left at once, without measuring its rows again.
     */
    stateKey?: string;
    /** A message to open at, centred (a link, a search result). */
    target?: string | null;
    timeline: ITimeline;
}

// The rows: messages with their day separators, the "New messages" line,
// then the messages being sent. `byApp`: a change of AI app starts a group.
function buildRows(
    timeline: ITimeline,
    lastReadOnOpen: number,
    me: string,
    byApp: boolean,
): Row[] {
    const rows: Row[] = [];
    let previous: Message | undefined;
    let unreadShown = false;
    for (const message of timeline.messages) {
        if (!previous || !sameDay(previous.created_at, message.created_at)) {
            rows.push({
                date: message.created_at,
                key: `day:${message.id}`,
                kind: 'day',
            });
        }
        const unread =
            !unreadShown &&
            previous !== undefined &&
            message.seq > lastReadOnOpen &&
            message.author !== me &&
            message.kind !== 'system';
        if (unread) {
            unreadShown = true;
            rows.push({ key: 'new', kind: 'new' });
        }
        rows.push({
            header: unread || startsGroup(previous, message, byApp),
            key: message.id,
            kind: 'message',
            message,
        });
        previous = message;
    }
    for (const pending of timeline.pending) {
        rows.push({ key: `pending:${pending.id}`, kind: 'pending', pending });
    }
    return rows;
}

/** "Today", "Yesterday", or the date, in the user's language. */
function DaySeparator({ date }: { date: string }) {
    const { __, locale } = useI18N();
    const day = DateTime.fromISO(date).setLocale(locale?.luxonCode ?? 'en-US');
    const today = DateTime.now().startOf('day');
    const label = day.hasSame(today, 'day')
        ? __('Today')
        : day.hasSame(today.minus({ days: 1 }), 'day')
          ? __('Yesterday')
          : day.toLocaleString(DateTime.DATE_HUGE);
    return (
        <div
            className={cn('flex', 'gap-3', 'items-center', 'px-4', 'py-2')}
            data-slot="chat-day"
            role="separator"
        >
            <span className={cn('bg-border', 'flex-1', 'h-px')} />
            <span
                className={cn(
                    'font-medium',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                {label}
            </span>
            <span className={cn('bg-border', 'flex-1', 'h-px')} />
        </div>
    );
}

/** The line above the first message unread when the chat was opened. */
function NewMessagesLine() {
    const { __ } = useI18N();
    return (
        <div
            className={cn('flex', 'gap-3', 'items-center', 'px-4', 'py-1')}
            data-slot="chat-new-messages"
            role="separator"
        >
            <span className={cn('bg-destructive/60', 'flex-1', 'h-px')} />
            <span className={cn('font-medium', 'text-destructive', 'text-xs')}>
                {__('New messages')}
            </span>
        </div>
    );
}

// Whether the user can see the page.
function pageSeen(): boolean {
    return document.visibilityState === 'visible' && document.hasFocus();
}

/**
 * A chat's messages, virtualised: opens on a target message, the first
 * unread one, or the bottom; loads older ones scrolling up without
 * jumping, and newer ones scrolling down after a jump; follows new ones
 * while at the latest, and offers to jump back there otherwise. Day
 * separators and a "New messages" line split it up. Reports what the user
 * has seen through `onRead`.
 */
function ChatTimeline({
    lastReadOnOpen,
    loadingNewer,
    loadingOlder,
    me,
    onJumpToLatest,
    onLoadNewer,
    onLoadOlder,
    onRead,
    readSeq,
    renderMessage,
    renderPending,
    start,
    stateKey,
    target,
    timeline,
}: IChatTimelineProps) {
    const { __ } = useI18N();
    const { showAIContent } = useWorkspaceSettings();
    const virtuoso = React.useRef<VirtuosoHandle>(null);
    const rows = React.useMemo(
        () => buildRows(timeline, lastReadOnOpen, me, showAIContent),
        [lastReadOnOpen, me, showAIContent, timeline],
    );
    const [atBottom, setAtBottom] = React.useState(true);

    // Rows added above shift the first index, so the view doesn't jump.
    const [first, setFirst] = React.useState({
        index: FIRST_INDEX,
        key: rows[0]?.key,
    });
    let firstIndex = first.index;
    if (rows[0]?.key !== first.key) {
        const moved = rows.findIndex((r) => r.key === first.key);
        firstIndex = moved > 0 ? first.index - moved : first.index;
        setFirst({ index: firstIndex, key: rows[0]?.key });
    }

    // Left lately with the same rows (newer ones may follow): back where
    // it was, sizes known.
    const [restore] = React.useState(() => {
        const state = stateKey && !target ? saved.get(stateKey) : undefined;
        return state &&
            state.first === rows[0]?.key &&
            rows.length >= state.count
            ? state.snapshot
            : undefined;
    });
    const rowsRef = React.useRef(rows);
    React.useEffect(() => {
        rowsRef.current = rows;
    }, [rows]);
    // Kept only when left scrolled up: left at the latest messages, it
    // opens at the latest (newer ones included) next time.
    const atLatestRef = React.useRef(false);
    React.useLayoutEffect(() => {
        const handle = virtuoso.current;
        if (!stateKey) return;
        return () => {
            if (atLatestRef.current) {
                saved.delete(stateKey);
                return;
            }
            handle?.getState((snapshot) =>
                saved.set(stateKey, {
                    count: rowsRef.current.length,
                    first: rowsRef.current[0]?.key,
                    snapshot,
                }),
            );
        };
    }, [stateKey]);

    // Opens on the target, else on the "New messages" line, else at the
    // bottom.
    const [initial] = React.useState(() => {
        const at = target ? rows.findIndex((r) => r.key === target) : -1;
        if (at >= 0) return { align: 'center' as const, index: at };
        const index = rows.findIndex((r) => r.kind === 'new');
        return index >= 0
            ? { align: 'start' as const, index }
            : { align: 'end' as const, index: Math.max(rows.length - 1, 0) };
    });

    // A message sent from here: back to the bottom to see it.
    const sent = timeline.pending.length;
    const sentRef = React.useRef(sent);
    React.useEffect(() => {
        if (sent > sentRef.current) {
            virtuoso.current?.scrollToIndex({
                align: 'end',
                behavior: 'auto',
                index: 'LAST',
            });
        }
        sentRef.current = sent;
    }, [sent]);

    // Read while the latest messages show and the page is seen.
    const latest = Math.max(timeline.messages.at(-1)?.seq ?? 0, readSeq ?? 0);
    const atLatest = atBottom && timeline.newerDone;
    React.useEffect(() => {
        atLatestRef.current = atLatest;
    }, [atLatest]);

    // Pinned to the bottom: opened there, it stays there as content grows
    // until the user scrolls away themselves; the list's own measuring
    // doesn't count.
    const pinned = React.useRef(!restore && initial.align === 'end');
    const userScrolled = React.useRef(false);
    const markUserScroll = () => {
        userScrolled.current = true;
    };
    const onBottomChange = (bottom: boolean) => {
        setAtBottom(bottom);
        if (bottom || userScrolled.current) pinned.current = bottom;
    };
    React.useEffect(() => {
        if (!atLatest || latest === 0) return;
        const read = () => {
            if (pageSeen()) onRead(latest);
        };
        read();
        window.addEventListener('focus', read);
        document.addEventListener('visibilitychange', read);
        return () => {
            window.removeEventListener('focus', read);
            document.removeEventListener('visibilitychange', read);
        };
    }, [atLatest, latest, onRead]);

    const renderRow = (_: number, row: Row) => {
        switch (row.kind) {
            case 'day':
                return <DaySeparator date={row.date} />;
            case 'new':
                return <NewMessagesLine />;
            case 'message':
                return renderMessage(row.message, row.header);
            case 'pending':
                return renderPending(row.pending);
        }
    };

    return (
        <div
            className={cn('flex-1', 'min-h-0', 'relative')}
            data-slot="chat-timeline"
        >
            <Virtuoso
                atBottomStateChange={onBottomChange}
                className={cn('absolute', 'inset-0')}
                components={{
                    Footer: () =>
                        loadingNewer ? (
                            <div
                                className={cn('flex', 'justify-center', 'py-3')}
                            >
                                <LoaderCircle
                                    aria-label={__('Loading…')}
                                    className={cn('animate-spin', 'size-4')}
                                />
                            </div>
                        ) : (
                            <div className={cn('h-2')} />
                        ),
                    Header: () => (
                        <div
                            className={cn(
                                'flex',
                                'justify-center',
                                'py-3',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                        >
                            {loadingOlder ? (
                                <LoaderCircle
                                    aria-label={__('Loading…')}
                                    className={cn('animate-spin', 'size-4')}
                                />
                            ) : timeline.olderDone ? (
                                (start ?? __('This is the start of the chat.'))
                            ) : null}
                        </div>
                    ),
                }}
                computeItemKey={(_, row) => row.key}
                data={rows}
                // A typical message: fewer passes measuring on opening.
                defaultItemHeight={40}
                endReached={() => {
                    if (!timeline.newerDone && !loadingNewer) onLoadNewer?.();
                }}
                firstItemIndex={firstIndex}
                followOutput={(bottom) =>
                    bottom && timeline.newerDone ? 'auto' : false
                }
                increaseViewportBy={{ bottom: 200, top: 400 }}
                initialTopMostItemIndex={restore ? undefined : initial}
                itemContent={renderRow}
                ref={virtuoso}
                restoreStateFrom={restore}
                startReached={() => {
                    if (!timeline.olderDone && !loadingOlder) onLoadOlder();
                }}
                // Content growing while pinned or at the latest (names,
                // images loading): still at the latest.
                totalListHeightChanged={() => {
                    if (
                        (pinned.current || atLatestRef.current) &&
                        timeline.newerDone
                    ) {
                        virtuoso.current?.scrollToIndex({
                            align: 'end',
                            index: 'LAST',
                        });
                    }
                }}
                // Scrolled by the user: from then on, leaving the bottom
                // unpins the list.
                onKeyDown={markUserScroll}
                onTouchMove={markUserScroll}
                onWheel={markUserScroll}
            />
            {!atLatest && (
                <Button
                    className={cn(
                        '-translate-x-1/2',
                        'absolute',
                        'bottom-3',
                        'left-1/2',
                        'shadow-md',
                    )}
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                        timeline.newerDone
                            ? virtuoso.current?.scrollToIndex({
                                  align: 'end',
                                  behavior: 'smooth',
                                  index: 'LAST',
                              })
                            : onJumpToLatest?.()
                    }
                >
                    <ArrowDown />
                    {__('Jump to latest')}
                </Button>
            )}
        </div>
    );
}

export { ChatTimeline };
