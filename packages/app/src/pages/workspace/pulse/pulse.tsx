import { Link } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import {
    AgendaCard,
    TeamCard,
} from '@busypeople/app/pages/workspace/home/blocks';
import { projectPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { ActivityCard } from '@busypeople/app/pages/workspace/pulse/activity';
import { ActiveChannelsCard } from '@busypeople/app/pages/workspace/pulse/channels';
import { PulseWelcomeDialog } from '@busypeople/app/pages/workspace/pulse/welcome-dialog';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/** How many projects the list shows, the most active first. */
const SHOWN_PROJECTS = 6;

/** One figure of the pulse: a number and what it counts. */
function Figure({ label, value }: { label: string; value: null | number }) {
    return (
        <Card className={cn('gap-1', 'py-4')}>
            <CardContent className={cn('flex', 'flex-col', 'gap-0.5')}>
                <span
                    className={cn(
                        'font-semibold',
                        'tabular-nums',
                        'text-2xl',
                        // Nothing to count: in the background.
                        !value && 'text-muted-foreground',
                    )}
                >
                    {value ?? '—'}
                </span>
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    {label}
                </span>
            </CardContent>
        </Card>
    );
}

/**
 * What changed in the team lately: what happened first (the activity),
 * then the most active projects and their sprint; beside, the figures
 * (each saying what it counts), the user's week, the active channels and
 * the newest members.
 */
const Pulse = () => {
    const { __, __n, __p } = useI18N();
    const { workspace } = useWorkspace();
    const { home: api } = useAPI();
    const { enabled: calendars } = useCalendars();
    const workspaceId = workspace?.id ?? '';
    useCompactPage({
        description: __('What changed in your team lately.'),
        title: __p('navigation', 'Pulse'),
    });

    const { data: pulse } = useAPIQuery(
        () =>
            workspaceId
                ? api.homePulseGet(workspaceId)
                : Promise.resolve({ data: null }),
        [api, workspaceId],
        '@busypeople/app/pages/workspace/pulse:pulse',
    );
    const projects = pulse?.projects ?? null;

    return (
        <div className={cn('flex', 'flex-col', 'gap-6')}>
            <div className={cn('gap-4', 'grid', 'lg:grid-cols-[1.4fr_1fr]')}>
                <div className={cn('flex', 'flex-col', 'gap-4', 'min-w-0')}>
                    {/* What moved first: why to come back here. */}
                    <ActivityCard />
                    <Card className={cn('gap-3')}>
                        <CardHeader>
                            <CardTitle className={cn('text-base')}>
                                {__('Projects')}
                            </CardTitle>
                            <CardDescription>
                                {__(
                                    'Your most active projects and their current sprint',
                                )}
                            </CardDescription>
                            <CardAction>
                                <Button asChild size="sm" variant="ghost">
                                    <Link to="/projects">
                                        {__('All projects')}
                                    </Link>
                                </Button>
                            </CardAction>
                        </CardHeader>
                        <CardContent
                            className={cn('flex', 'flex-col', 'gap-3')}
                        >
                            {!projects ? (
                                <Skeleton className={cn('h-24', 'w-full')} />
                            ) : projects.length === 0 ? (
                                <p
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {__('You aren’t in a project yet.')}
                                </p>
                            ) : (
                                projects
                                    .slice(0, SHOWN_PROJECTS)
                                    .map((project) => {
                                        const { sprint } = project;
                                        const percent =
                                            sprint && sprint.tasks_count
                                                ? Math.round(
                                                      (sprint.done_tasks_count /
                                                          sprint.tasks_count) *
                                                          100,
                                                  )
                                                : 0;
                                        return (
                                            <Link
                                                className={cn(
                                                    '-mx-2',
                                                    'flex',
                                                    'flex-col',
                                                    'gap-1.5',
                                                    'hover:bg-accent',
                                                    'px-2',
                                                    'py-1.5',
                                                    'rounded-md',
                                                )}
                                                key={project.id}
                                                to={projectPath(project.slug)}
                                            >
                                                <span
                                                    className={cn(
                                                        'flex',
                                                        'gap-2',
                                                        'items-baseline',
                                                        'justify-between',
                                                        'text-sm',
                                                    )}
                                                >
                                                    <span
                                                        className={cn(
                                                            'font-medium',
                                                            'truncate',
                                                        )}
                                                    >
                                                        {project.name}
                                                        {sprint && (
                                                            <span
                                                                className={cn(
                                                                    'font-normal',
                                                                    'text-muted-foreground',
                                                                )}
                                                            >
                                                                {' · '}
                                                                {__(
                                                                    'Sprint %d',
                                                                    sprint.number,
                                                                )}
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span
                                                        className={cn(
                                                            'shrink-0',
                                                            'tabular-nums',
                                                            'text-muted-foreground',
                                                            'text-xs',
                                                        )}
                                                    >
                                                        {sprint
                                                            ? __(
                                                                  '%d of %d done',
                                                                  sprint.done_tasks_count,
                                                                  sprint.tasks_count,
                                                              )
                                                            : __n(
                                                                  '%d open task',
                                                                  '%d open tasks',
                                                                  project.opened_tasks_count,
                                                                  project.opened_tasks_count,
                                                              )}
                                                    </span>
                                                </span>
                                                {sprint && (
                                                    <span
                                                        aria-label={__(
                                                            '%d of %d tasks done',
                                                            sprint.done_tasks_count,
                                                            sprint.tasks_count,
                                                        )}
                                                        aria-valuemax={100}
                                                        aria-valuemin={0}
                                                        aria-valuenow={percent}
                                                        className={cn(
                                                            'bg-muted',
                                                            'block',
                                                            'h-1.5',
                                                            'overflow-hidden',
                                                            'rounded-full',
                                                        )}
                                                        role="progressbar"
                                                    >
                                                        <span
                                                            className={cn(
                                                                'bg-primary',
                                                                'block',
                                                                'h-full',
                                                            )}
                                                            style={{
                                                                width: `${percent}%`,
                                                            }}
                                                        />
                                                    </span>
                                                )}
                                            </Link>
                                        );
                                    })
                            )}
                        </CardContent>
                    </Card>
                </div>
                <div className={cn('flex', 'flex-col', 'gap-4')}>
                    {/* The figures, each saying what it counts. */}
                    <div className={cn('gap-3', 'grid', 'grid-cols-2')}>
                        <Figure
                            label={__('open tasks in your projects')}
                            value={pulse?.open_tasks ?? null}
                        />
                        <Figure
                            label={__('tasks done this week in your projects')}
                            value={pulse?.done_this_week ?? null}
                        />
                        <Figure
                            label={__('pages waiting for review')}
                            value={pulse?.reviews_waiting ?? null}
                        />
                        {calendars && (
                            <Figure
                                label={__('events in your calendar this week')}
                                value={pulse?.events_this_week ?? null}
                            />
                        )}
                    </div>
                    <AgendaCard
                        days={7}
                        title={__('Your calendar this week')}
                    />
                    <ActiveChannelsCard />
                    <TeamCard
                        description={__('The newest members first')}
                        title={__('New here')}
                    />
                </div>
            </div>
            <PulseWelcomeDialog />
        </div>
    );
};

export default Pulse;
