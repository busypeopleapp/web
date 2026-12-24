import * as React from 'react';
import { Link } from 'react-router';

import { documentPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import {
    projectPath,
    taskShortPath,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import type { WorkspacesActivityOutput } from '@busypeople/server/client/api';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { UserAvatar } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronLeft, ChevronRight, UserRound } from 'lucide-react';
import { DateTime } from 'luxon';

/** How many of the latest events the feed shows. */
/** How many events a page of the activity holds. */
const PAGE = 10;
/** How many events are read at most (the server's page). */
const READ = 100;

/**
 * What happened lately in the user's projects and pages: tasks created,
 * completed or reopened, sprints started or closed, milestones reached,
 * pages created, published or approved by a guest, members who joined. Newest first.
 */
export function ActivityCard() {
    const { __, __p, locale } = useI18N();
    const { workspaces } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const memberName = useMemberName();
    // The past year's, read once and paged here: the server gives no
    // total, and a fixed range keeps the pages and their count stable.
    const [since] = React.useState(() =>
        DateTime.now().minus({ years: 1 }).toUTC().toISO(),
    );
    // The page shown, the latest first (0).
    const [page, setPage] = React.useState(0);
    const { data, loading } = useAPIQuery(
        () =>
            workspaceId
                ? workspaces
                      .workspacesActivityGet(
                          workspaceId,
                          `items=0-${READ - 1}`,
                          since,
                      )
                      .then((r) => ({ data: r.data.list }))
                : Promise.resolve({ data: null }),
        [since, workspaceId, workspaces],
        '@busypeople/app/pages/workspace/pulse:activity',
    );
    // More than read: said as "100+".
    const capped = (data?.length ?? 0) >= READ;
    const number = (n: number) => n.toLocaleString(locale.luxonCode);
    const actors = useMembers(
        workspaces,
        workspaceId,
        (data ?? []).flatMap((a) => (a.actor ? [a.actor] : [])),
    );

    const describe = (a: WorkspacesActivityOutput, who: string) => {
        const t = a.target;
        const task = `#${t.number ?? ''} ${t.name ?? ''}`.trim();
        const project = a.project?.name ?? '';
        switch (a.type) {
            case 'task.created':
                return __('%s created %s', who, task);
            case 'task.completed':
                return __('%s completed %s', who, task);
            // Done without being completed.
            case 'task.closed':
                return __('%s closed %s', who, task);
            case 'task.reopened':
                return __('%s reopened %s', who, task);
            case 'sprint.started':
                return __('%s started sprint %d in %s', who, t.number, project);
            case 'sprint.closed':
                return __('%s closed sprint %d in %s', who, t.number, project);
            case 'milestone.completed':
                return __('%s reached the milestone %s', who, t.name ?? '');
            case 'page.created':
                return __('%s created the page %s', who, t.name ?? '');
            case 'page.published':
                return a.guest
                    ? __('%s approved %s', who, t.name ?? '')
                    : __('%s published %s', who, t.name ?? '');
            case 'member.joined':
                return __('%s joined the workspace', who);
            default:
                return null;
        }
    };
    const href = (a: WorkspacesActivityOutput): string => {
        const t = a.target;
        switch (t.kind) {
            case 'task':
                return t.number ? taskShortPath(t.number) : '/projects';
            case 'milestone':
                return a.project && t.id
                    ? projectPath(a.project.slug, `milestones/${t.id}`)
                    : '/projects';
            case 'sprint':
                return a.project ? projectPath(a.project.slug) : '/projects';
            case 'document':
                return t.id ? documentPath(t.id) : '/docs';
            case 'member':
                return t.id
                    ? `/chats/with/${encodeURIComponent(t.id)}`
                    : '/chats';
        }
    };

    const all = (data ?? []).flatMap((a) => {
        // No actor: someone from outside, else a former member.
        const who = a.guest
            ? a.guest.name
            : memberName(a.actor ? actors[a.actor] : null);
        const text = describe(a, who);
        return text ? [{ a, text }] : [];
    });
    const total = all.length;
    const pages = Math.max(1, Math.ceil(total / PAGE));
    const items = all.slice(page * PAGE, (page + 1) * PAGE);

    return (
        <Card className={cn('gap-3', 'min-w-0')}>
            <CardHeader>
                <CardTitle className={cn('text-base')}>
                    {__('Activity')}
                </CardTitle>
                <CardDescription>
                    {__('Lately in your projects and pages')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                {loading && !data ? (
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        <Skeleton className={cn('h-5', 'w-3/4')} />
                        <Skeleton className={cn('h-5', 'w-1/2')} />
                    </div>
                ) : items.length ? (
                    <ul className={cn('flex', 'flex-col')}>
                        {items.map(({ a, text }) => (
                            <li key={a.id}>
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
                                    to={href(a)}
                                >
                                    {a.guest ? (
                                        <span
                                            aria-hidden
                                            className={cn(
                                                'bg-muted',
                                                'flex',
                                                'items-center',
                                                'justify-center',
                                                'rounded-full',
                                                'shrink-0',
                                                'size-6',
                                                'text-muted-foreground',
                                            )}
                                        >
                                            <UserRound
                                                className={cn('size-3.5')}
                                            />
                                        </span>
                                    ) : (
                                        <UserAvatar
                                            api={workspaces}
                                            id={a.actor}
                                            size="sm"
                                            workspaceId={workspaceId}
                                        />
                                    )}
                                    <span
                                        className={cn(
                                            'flex-1',
                                            'min-w-0',
                                            'truncate',
                                        )}
                                    >
                                        {text}
                                    </span>
                                    {a.guest && (
                                        <Badge
                                            className={cn('shrink-0')}
                                            variant="secondary"
                                        >
                                            {__p('attendee', 'External')}
                                        </Badge>
                                    )}
                                    <span
                                        className={cn(
                                            'shrink-0',
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        <RelativeTime
                                            at={a.at}
                                            focusable={false}
                                        />
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('Nothing happened lately.')}
                    </p>
                )}
                {pages > 1 && (
                    <nav
                        aria-label={__('Activity pages')}
                        className={cn(
                            'flex',
                            'gap-1',
                            'items-center',
                            'justify-end',
                            'pt-3',
                        )}
                        data-slot="activity-pages"
                    >
                        <span
                            className={cn(
                                'mr-2',
                                'tabular-nums',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                        >
                            {__(
                                '%s–%s of %s',
                                number(page * PAGE + 1),
                                number(Math.min(total, (page + 1) * PAGE)),
                                capped ? `${number(total)}+` : number(total),
                            )}
                        </span>
                        <Button
                            aria-label={__p('activity-page', 'Newer')}
                            disabled={page === 0}
                            size="icon-sm"
                            title={__p('activity-page', 'Newer')}
                            variant="ghost"
                            onClick={() => setPage((p) => p - 1)}
                        >
                            <ChevronLeft />
                        </Button>
                        <Button
                            aria-label={__p('activity-page', 'Older')}
                            disabled={page >= pages - 1}
                            size="icon-sm"
                            title={__p('activity-page', 'Older')}
                            variant="ghost"
                            onClick={() => setPage((p) => p + 1)}
                        >
                            <ChevronRight />
                        </Button>
                    </nav>
                )}
            </CardContent>
        </Card>
    );
}
