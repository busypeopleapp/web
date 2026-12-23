import { type DependencyList, useEffect, useRef, useState } from 'react';

import { contentRange } from '@busypeople/lib/http/content-range';
import { mcpTargetPath } from '@busypeople/lib/mcp/targets';
import { formatDateTimeLocalized } from '@busypeople/lib/time/format';
import type { OauthCallOutput } from '@busypeople/server/client/api';
import { Badge } from '@busypeople/ui/components/badge';
import { Pagination } from '@busypeople/ui/components/pagination';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import type { LinkComponent } from '@busypeople/ui/layout/dashboard';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Bell,
    Box,
    Calendar,
    CalendarClock,
    FileText,
    FolderKanban,
    FolderTree,
    Hash,
    type LucideIcon,
    MessageSquare,
    SquareCheck,
} from 'lucide-react';

/** Calls shown per page. */
const CALLS_PAGE_SIZE = 20;

/**
 * A call as the history shows it: when, how it went, how long it took, and
 * what it acted on.
 */
type ICall = Pick<
    OauthCallOutput,
    'created_at' | 'duration_ms' | 'error_message' | 'id' | 'outcome' | 'target'
>;

interface ICallHistoryProps<C extends ICall> {
    /** What a call did, in words; its raw name as the title. */
    action: (call: C) => { label: string; title: string };
    /** When to read the calls again from the start. */
    deps: DependencyList;
    /** A page of calls, newest first, for a `Range` (`items=0-19`). */
    fetchPage: (
        range: string,
    ) => Promise<{ data: { list: C[] }; headers?: unknown; status: number }>;
    /** Renders the links to what the calls acted on (the router's). */
    linkComponent?: LinkComponent;
    /** Names the logs of the query. */
    name: string;
}

/**
 * Calls made on someone's behalf (a connected app's), newest first, one
 * page at a time: when, what, on what, how it went, how long it took.
 */
function CallHistory<C extends ICall>({
    action,
    deps,
    fetchPage,
    linkComponent: Link = 'a',
    name,
}: ICallHistoryProps<C>) {
    const { __ } = useI18N();
    const [page, setPage] = useState(1);
    const top = useRef<HTMLDivElement>(null);
    // Other calls: from the start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => setPage(1), deps);
    const { data, error, loading } = useAPIQuery(
        async () => {
            const offset = (page - 1) * CALLS_PAGE_SIZE;
            const res = await fetchPage(
                `items=${offset}-${offset + CALLS_PAGE_SIZE - 1}`,
            );
            const { list } = res.data;
            // No total: they all came in one answer.
            const total =
                contentRange(res.headers)?.total ?? offset + list.length;
            return { data: { list, total } };
        },
        [...deps, page],
        name,
    );
    const count = Math.ceil((data?.total ?? 0) / CALLS_PAGE_SIZE);

    // The page's end was in sight: its start is, for the next one.
    const goTo = (next: number) => {
        setPage(next);
        if ((top.current?.getBoundingClientRect().top ?? 0) < 0) {
            top.current?.scrollIntoView({ block: 'start' });
        }
    };

    if (!loading && !error && data?.list.length === 0) {
        return (
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__('No activity yet.')}
            </p>
        );
    }
    return (
        <div
            className={cn('flex', 'flex-col', 'gap-2', 'scroll-mt-16')}
            ref={top}
        >
            {error ? (
                <p className={cn('text-destructive', 'text-sm')} role="alert">
                    {__('The activity couldn’t be loaded.')}
                </p>
            ) : data ? (
                <ol
                    aria-busy={loading}
                    aria-label={__('Activity')}
                    className={cn(
                        'border',
                        'divide-y',
                        'rounded-md',
                        'text-sm',

                        loading && 'opacity-50',
                    )}
                    data-slot="call-history"
                >
                    {data.list.map((call) => (
                        <CallRow
                            action={action(call)}
                            call={call}
                            key={call.id}
                            link={Link}
                        />
                    ))}
                </ol>
            ) : (
                <Skeleton className={cn('h-8', 'w-full')} />
            )}
            <Pagination count={count} page={page} onPageChange={goTo} />
        </div>
    );
}

/** One call: when, what it did, on what, how it went, how long it took. */
function CallRow({
    action,
    call,
    link: Link,
}: {
    action: { label: string; title: string };
    call: ICall;
    link: LinkComponent;
}) {
    const { __, __p, locale } = useI18N();
    const path = mcpTargetPath(call.target);
    const outcome = {
        denied: { label: __p('mcp-call', 'Denied'), variant: 'destructive' },
        error: { label: __p('mcp-call', 'Failed'), variant: 'destructive' },
        ok: { label: __p('mcp-call', 'OK'), variant: 'secondary' },
        rate_limited: {
            label: __p('mcp-call', 'Too many calls'),
            variant: 'destructive',
        },
    } as const;
    const shown = outcome[call.outcome] ?? outcome.error;

    return (
        <li
            className={cn('flex', 'flex-col', 'gap-1', 'px-3', 'py-2')}
            data-outcome={call.outcome}
        >
            <div
                className={cn(
                    'flex',
                    'flex-wrap',
                    'gap-x-3',
                    'gap-y-1',
                    'items-center',
                )}
            >
                <time
                    className={cn(
                        'text-muted-foreground',
                        'tabular-nums',
                        'text-xs',
                    )}
                    dateTime={call.created_at}
                >
                    {formatDateTimeLocalized(call.created_at, locale)}
                </time>
                <span className={cn('font-medium')} title={action.title}>
                    {action.label}
                </span>
                {call.target && <TargetType type={call.target.type} />}
                {call.target &&
                    (path ? (
                        <Link
                            className={cn('hover:underline', 'truncate')}
                            href={path}
                        >
                            {call.target.label}
                        </Link>
                    ) : (
                        <span className={cn('truncate')}>
                            {call.target.label}
                        </span>
                    ))}
                <span className={cn('flex-1')} />
                <Badge variant={shown.variant}>{shown.label}</Badge>
                <span
                    className={cn(
                        'text-muted-foreground',
                        'tabular-nums',
                        'text-xs',
                    )}
                >
                    {__('%d ms', call.duration_ms)}
                </span>
            </div>
            {call.error_message && (
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {call.error_message}
                </p>
            )}
        </li>
    );
}

/**
 * The kind of object a call acted on, as an icon named for it: a generic
 * one, and the raw name, for a kind not known here.
 */
function TargetType({ type }: { type: string }) {
    const { __p } = useI18N();
    const known: Record<string, { icon: LucideIcon; name: string }> = {
        calendar: { icon: Calendar, name: __p('mcp-target', 'Calendar') },
        channel: { icon: Hash, name: __p('mcp-target', 'Channel') },
        document: { icon: FileText, name: __p('mcp-target', 'Document') },
        event: { icon: CalendarClock, name: __p('mcp-target', 'Event') },
        message: { icon: MessageSquare, name: __p('mcp-target', 'Message') },
        notification: {
            icon: Bell,
            name: __p('mcp-target', 'Notification'),
        },
        project: { icon: FolderKanban, name: __p('mcp-target', 'Project') },
        project_group: {
            icon: FolderTree,
            name: __p('mcp-target', 'Project group'),
        },
        task: { icon: SquareCheck, name: __p('mcp-target', 'Task') },
    };
    const { icon: Icon, name } = known[type] ?? { icon: Box, name: type };
    return (
        <Icon
            aria-label={name}
            className={cn('shrink-0', 'size-3.5', 'text-muted-foreground')}
            data-target-type={type}
            role="img"
        />
    );
}

export { CallHistory };
