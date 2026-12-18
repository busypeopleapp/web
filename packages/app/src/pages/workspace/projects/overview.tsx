import { Link, useNavigate } from 'react-router';

import ActivityItem from '@busypeople/app/pages/workspace/projects/activity-item';
import { ProjectDocumentsCard } from '@busypeople/app/pages/workspace/projects/documents-card';
import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { useProjectOutlet } from '@busypeople/app/pages/workspace/projects/project-outlet';
import { projectPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { useProjectSprints } from '@busypeople/app/pages/workspace/projects/sprints/context';
import { CurrentSprintCard } from '@busypeople/app/pages/workspace/projects/sprints/current-card';
import { rangeTotal } from '@busypeople/lib/documents/widgets';
import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import { DateTime } from '@busypeople/lib/time/types';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Activity, Flag, ListTodo, Plus, Users } from 'lucide-react';

// Entries listed in the last 24 hours card.
const ACTIVITIES_LIMIT = 15;

/**
 * First tab of the project page: task, member and weekly activity counts,
 * and the activity of the last 24 hours.
 */
const ProjectOverview = () => {
    const { __, __n } = useI18N();
    const { projectId: id, slug: projectSlug } = useCurrentProject();
    const {
        enabled: milestonesEnabled,
        loaded: milestonesLoaded,
        milestones,
    } = useProjectMilestones();
    const openMilestones = milestones.filter((m) => !m.completed_at).length;
    const navigate = useNavigate();
    const { projects: projectsAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { project: data } = useProjectOutlet();
    const { readOnly } = useWorkspaceState();
    // Closing a sprint changes the current one: refetch the activity
    // counts and feed, which now include the close.
    const { currentNumber: currentSprint, enabled: sprintsEnabled } =
        useProjectSprints();

    // Start dates are computed when each fetch runs, so they are not
    // dependencies (a new value on every render would refetch in a loop).

    // Activity count of the current week (weeks start on Monday, as in the
    // task list filters).
    const { data: weekData } = useAPIQuery(
        () =>
            projectsAPI.projectsIdActivitiesCountGet(
                workspace?.id ?? '',
                id ?? '',
                undefined,
                undefined,
                undefined,
                DateTime.now().startOf('week').toISO() ?? undefined,
            ),
        [projectsAPI, workspace, id, currentSprint],
        '@busypeople/app/pages/workspace/projects/overview:weekActivitiesCount',
    );

    // Activity of the last 24 hours, listed in the bottom card.
    const { data: dayData } = useAPIQuery(
        () =>
            projectsAPI.projectsIdActivitiesGet(
                workspace?.id ?? '',
                id ?? '',
                `items=0-${ACTIVITIES_LIMIT - 1}`,
                undefined,
                undefined,
                undefined,
                DateTime.now().minus({ hours: 24 }).toISO() ?? undefined,
            ),
        [projectsAPI, workspace, id, currentSprint],
        '@busypeople/app/pages/workspace/projects/overview:dayActivities',
    );
    const activities = dayData?.list ?? [];

    // The open tasks, apart from their subtasks: the project counts both,
    // the top-level ones are counted from the task list's total.
    const openCount = data?.opened_tasks_count;
    const { data: openTopLevel } = useAPIQuery(
        async () => {
            if (!workspace || !id) return { data: null };
            const res = await listProjectTasks(projectsAPI, workspace.id, id, {
                range: 'items=0-0',
                topLevelOnly: true,
            });
            return { data: rangeTotal(res.headers, res.data.list.length) };
        },
        // Read again as the project's count changes.
        [projectsAPI, workspace, id, openCount],
        '@busypeople/app/pages/workspace/projects/overview:openTopLevelCount',
    );
    const openTasks =
        openTopLevel !== null && openCount !== undefined
            ? Math.min(openTopLevel, openCount)
            : null;
    const openSubTasks =
        openTasks !== null && openCount !== undefined
            ? openCount - openTasks
            : 0;

    return (
        <div className={cn('flex', 'flex-col', 'gap-6')}>
            {/* The number cards: one row on large screens (3 or 4 cards,
                with or without milestones), 2 columns below. With 3 cards
                on 2 columns, the last one spans both, leaving no gap. */}
            <div
                className={cn(
                    'gap-4',
                    'grid',
                    'grid-cols-1',
                    'sm:grid-cols-2',

                    milestonesEnabled ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
                )}
            >
                <Link
                    className={cn(
                        'block',
                        'focus-visible:outline-none',
                        'focus-visible:ring-[3px]',
                        'focus-visible:ring-ring/50',
                        'group',
                        'hover:bg-accent/30',
                        'rounded-xl',
                        'transition-colors',
                    )}
                    to={id ? projectPath(projectSlug, `tasks`) : '#'}
                >
                    <Card
                        className={cn(
                            'group-hover:border-foreground/40',
                            'h-full',
                            'transition-colors',
                        )}
                    >
                        <CardHeader>
                            <CardDescription>
                                {__n('Open task', 'Open tasks', openTasks ?? 0)}
                            </CardDescription>
                            <CardTitle
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'items-center',
                                    'text-3xl',
                                )}
                            >
                                <ListTodo
                                    className={cn(
                                        'size-6',
                                        'text-muted-foreground',
                                    )}
                                />
                                {openTasks ?? '—'}
                                {/* None on an archived project or in a read-only workspace. */}
                                {!data?.archived_at && !readOnly && (
                                    <Button
                                        className={cn('ml-auto')}
                                        size="sm"
                                        variant="outline"
                                        onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            if (id) {
                                                navigate(
                                                    projectPath(
                                                        projectSlug,
                                                        'new/task',
                                                    ),
                                                );
                                            }
                                        }}
                                    >
                                        <Plus className={cn('size-4')} />
                                        {__('Create task')}
                                    </Button>
                                )}
                            </CardTitle>
                            {/* Their subtasks, apart: "(3 subtasks)". */}
                            {openSubTasks > 0 && (
                                <span
                                    className={cn(
                                        'pl-8',
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {__n(
                                        '(%d subtask)',
                                        '(%d subtasks)',
                                        openSubTasks,
                                        openSubTasks,
                                    )}
                                </span>
                            )}
                        </CardHeader>
                    </Card>
                </Link>
                <Link
                    className={cn(
                        'block',
                        'focus-visible:outline-none',
                        'focus-visible:ring-[3px]',
                        'focus-visible:ring-ring/50',
                        'group',
                        'hover:bg-accent/30',
                        'rounded-xl',
                        'transition-colors',
                    )}
                    to={id ? projectPath(projectSlug, `members`) : '#'}
                >
                    <Card
                        className={cn(
                            'group-hover:border-foreground/40',
                            'h-full',
                            'transition-colors',
                        )}
                    >
                        <CardHeader>
                            <CardDescription>
                                {__n(
                                    'Member',
                                    'Members',
                                    data?.members_count ?? 0,
                                )}
                            </CardDescription>
                            <CardTitle
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'items-center',
                                    'text-3xl',
                                )}
                            >
                                <Users
                                    className={cn(
                                        'size-6',
                                        'text-muted-foreground',
                                    )}
                                />
                                {data?.members_count ?? '—'}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                </Link>
                {milestonesEnabled && (
                    <Link
                        className={cn(
                            'block',
                            'focus-visible:outline-none',
                            'focus-visible:ring-[3px]',
                            'focus-visible:ring-ring/50',
                            'group',
                            'hover:bg-accent/30',
                            'rounded-xl',
                            'transition-colors',
                        )}
                        to={projectPath(projectSlug, 'milestones')}
                    >
                        <Card
                            className={cn(
                                'group-hover:border-foreground/40',
                                'h-full',
                                'transition-colors',
                            )}
                        >
                            <CardHeader>
                                <CardDescription>
                                    {__n(
                                        'Open milestone',
                                        'Open milestones',
                                        openMilestones,
                                    )}
                                </CardDescription>
                                <CardTitle
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'items-center',
                                        'text-3xl',
                                    )}
                                >
                                    <Flag
                                        className={cn(
                                            'size-6',
                                            'text-muted-foreground',
                                        )}
                                    />
                                    {milestonesLoaded ? openMilestones : '—'}
                                </CardTitle>
                                {milestonesLoaded && (
                                    <CardDescription>
                                        {__n(
                                            '%d milestone in total',
                                            '%d milestones in total',
                                            milestones.length,
                                            milestones.length,
                                        )}
                                    </CardDescription>
                                )}
                            </CardHeader>
                        </Card>
                    </Link>
                )}
                <Link
                    className={cn(
                        'block',
                        'focus-visible:outline-none',
                        'focus-visible:ring-[3px]',
                        'focus-visible:ring-ring/50',
                        'group',
                        'hover:bg-accent/30',
                        'rounded-xl',
                        'transition-colors',

                        !milestonesEnabled && [
                            'lg:col-span-1',
                            'sm:col-span-2',
                        ],
                    )}
                    to={id ? projectPath(projectSlug, `activities`) : '#'}
                >
                    <Card
                        className={cn(
                            'group-hover:border-foreground/40',
                            'h-full',
                            'transition-colors',
                        )}
                    >
                        <CardHeader>
                            <CardDescription>
                                {__('Activity this week')}
                            </CardDescription>
                            <CardTitle
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'items-center',
                                    'text-3xl',
                                )}
                            >
                                <Activity
                                    className={cn(
                                        'size-6',
                                        'text-muted-foreground',
                                    )}
                                />
                                {weekData?.count ?? '—'}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                </Link>
            </div>

            {sprintsEnabled && <CurrentSprintCard />}

            {id && <ProjectDocumentsCard projectId={id} />}

            {/* Hidden when nothing happened in the last 24 hours. */}
            {workspace && id && activities.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle>
                            {__('Activity in the last 24 hours')}
                        </CardTitle>
                        <CardDescription>
                            {__('Latest updates from project members.')}
                        </CardDescription>
                        <CardAction>
                            <Button asChild size="sm" variant="link">
                                <Link
                                    to={projectPath(projectSlug, `activities`)}
                                >
                                    {__('View all activity')}
                                </Link>
                            </Button>
                        </CardAction>
                    </CardHeader>
                    <CardContent>
                        <ul className={cn('flex', 'flex-col', 'gap-3')}>
                            {activities.map((item) => (
                                <ActivityItem
                                    item={item}
                                    key={item.id}
                                    projectId={id}
                                    workspaceId={workspace.id}
                                />
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            )}
        </div>
    );
};

export default ProjectOverview;
