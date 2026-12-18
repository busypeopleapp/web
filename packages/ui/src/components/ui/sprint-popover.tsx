import { rangeTotal } from '@busypeople/lib/documents/widgets';
import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import { DateTime } from '@busypeople/lib/time/types';
import { ProjectsIdTasksGetOrderEnum } from '@busypeople/server/client/api';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Popover,
    PopoverAnchor,
    PopoverContent,
} from '@busypeople/ui/components/popover';
import { ReferenceChip } from '@busypeople/ui/components/reference-chip';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ListTodo } from 'lucide-react';

/** How many of its open tasks the popup lists. */
const SHOWN_TASKS = 5;

/** A sprint's details, read once shown. */
function SprintDetails({
    name,
    number,
    project,
    tasksHref,
}: {
    name?: null | string;
    number: number;
    project: string;
    tasksHref: string;
}) {
    const { __, __n, __p, locale } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const { linkComponent: Link } = useReferences();
    const workspaceId = workspace?.id ?? '';

    const { data, error } = useAPIQuery(
        async () => {
            const [sprint, open] = await Promise.all([
                api.projectsIdSprintsSprintGet(
                    workspaceId,
                    project,
                    String(number),
                ),
                // Its first open tasks, in the board's order.
                listProjectTasks(api, workspaceId, project, {
                    order: ProjectsIdTasksGetOrderEnum.Position,
                    range: `items=0-${SHOWN_TASKS - 1}`,
                    sprint: [String(number)],
                    topLevelOnly: true,
                }),
            ]);
            return {
                data: {
                    open: open.data.list,
                    openCount: rangeTotal(open.headers, open.data.list.length),
                    sprint: sprint.data,
                },
            };
        },
        [api, number, project, workspaceId],
        '@busypeople/ui/components/ui/sprint-popover',
    );

    if (error) {
        return (
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__('This sprint can’t be shown.')}
            </p>
        );
    }
    if (!data) {
        return (
            <div className={cn('flex', 'flex-col', 'gap-2')}>
                <Skeleton className={cn('h-5', 'w-1/2')} />
                <Skeleton className={cn('h-2', 'w-full')} />
                <Skeleton className={cn('h-20', 'w-full')} />
            </div>
        );
    }

    const { open, openCount, sprint } = data;
    const lang = locale?.luxonCode ?? 'en-US';
    const day = (iso: string) =>
        DateTime.fromISO(iso).setLocale(lang).toLocaleString(DateTime.DATE_MED);
    const percent = sprint.tasks_count
        ? Math.round((sprint.done_tasks_count / sprint.tasks_count) * 100)
        : 0;
    const state = sprint.closed
        ? __p('sprint-state', 'Closed')
        : sprint.current
          ? __p('sprint-state', 'Current')
          : __p('sprint-state', 'Upcoming');
    const seeAll = (
        <>
            <ListTodo aria-hidden />
            {__n(
                'See its task',
                'See all %d tasks',
                sprint.tasks_count,
                sprint.tasks_count,
            )}
        </>
    );

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-3')}
            data-slot="sprint-popover"
        >
            <div
                className={cn(
                    'flex',
                    'gap-2',
                    'items-start',
                    'justify-between',
                )}
            >
                <div className={cn('min-w-0')}>
                    <h3 className={cn('font-semibold', 'leading-snug')}>
                        {__('Sprint %d', sprint.number)}
                        {name && (
                            <span className={cn('font-normal')}> · {name}</span>
                        )}
                    </h3>
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {day(sprint.start_date)} – {day(sprint.end_date)}
                    </p>
                </div>
                <Badge variant={sprint.current ? 'default' : 'secondary'}>
                    {state}
                </Badge>
            </div>
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <div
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
                        'h-1.5',
                        'overflow-hidden',
                        'rounded-full',
                    )}
                    role="progressbar"
                >
                    <div
                        className={cn('bg-primary', 'h-full')}
                        style={{ width: `${percent}%` }}
                    />
                </div>
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__(
                        '%d of %d tasks done',
                        sprint.done_tasks_count,
                        sprint.tasks_count,
                    )}
                </p>
            </div>
            {open.length > 0 ? (
                <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                    <p
                        className={cn(
                            'font-medium',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {__('Open tasks')}
                    </p>
                    <ul className={cn('flex', 'flex-col', 'gap-1')}>
                        {open.map((task) => (
                            <li key={task.id}>
                                <ReferenceChip id={task.id} kind="task" />
                            </li>
                        ))}
                    </ul>
                    {openCount > open.length && (
                        <p className={cn('text-muted-foreground', 'text-xs')}>
                            {__n(
                                'and %d more open',
                                'and %d more open',
                                openCount - open.length,
                                openCount - open.length,
                            )}
                        </p>
                    )}
                </div>
            ) : (
                sprint.tasks_count > 0 && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('All its tasks are done.')}
                    </p>
                )
            )}
            {sprint.tasks_count > 0 && (
                <div className={cn('flex', 'justify-end')}>
                    <Button asChild size="sm" variant="outline">
                        {Link ? (
                            <Link href={tasksHref}>{seeAll}</Link>
                        ) : (
                            <a href={tasksHref}>{seeAll}</a>
                        )}
                    </Button>
                </div>
            )}
        </div>
    );
}

interface ISprintPopoverProps {
    /** Shown next to this element (a sprint clicked in a calendar). */
    anchor: HTMLElement;
    /** Its name, when it has one. */
    name?: null | string;
    /** Its number. */
    number: number;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /** Its project. */
    project: string;
    /** The project's task list, filtered on the sprint. */
    tasksHref: string;
}

/**
 * A sprint at a glance: its dates, whether it's current, upcoming or
 * closed, how many of its tasks are done, its first open tasks (each
 * opening its own popup), and a link to all of them in the task list.
 */
function SprintPopover({
    anchor,
    name,
    number,
    onOpenChange,
    open,
    project,
    tasksHref,
}: ISprintPopoverProps) {
    return (
        <Popover open={open} onOpenChange={onOpenChange}>
            <PopoverAnchor virtualRef={{ current: anchor }} />
            <PopoverContent
                align="start"
                className={cn('max-w-[calc(100vw-2rem)]', 'w-96')}
                collisionPadding={16}
            >
                {open && (
                    <SprintDetails
                        name={name}
                        number={number}
                        project={project}
                        tasksHref={tasksHref}
                    />
                )}
            </PopoverContent>
        </Popover>
    );
}

export { SprintPopover };
