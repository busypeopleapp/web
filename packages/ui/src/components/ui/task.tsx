import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { DateTime } from '@busypeople/lib/time/types';
import type {
    ProjectsApi,
    ProjectsTaskOutput,
} from '@busypeople/server/client/api';
import {
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
} from '@busypeople/ui/components/hover-card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Archive,
    CalendarDays,
    CheckCircle2,
    CircleSlash,
    ListTree,
} from 'lucide-react';
import type { Logger } from 'tslog';

/**
 * Synchronous cache of resolved tasks keyed by `workspaceId|projectId|taskId`.
 *
 * Entries live for the lifetime of the page; there's no TTL because task
 * metadata rarely changes during a session and a stale name is preferable to
 * a flicker when the same task is rendered multiple times.
 */
const taskCache = new Map<string, ProjectsTaskOutput>();

/**
 * In-flight task lookups keyed the same way as `taskCache`. Multiple `<Task>`
 * components mounted with the same id reuse the same promise so we only fire
 * one network request per task per page load.
 */
const inflight = new Map<string, Promise<ProjectsTaskOutput | null>>();

function cacheKey(
    workspaceId: string,
    projectId: string,
    taskId: string,
): string {
    return `${workspaceId}|${projectId}|${taskId}`;
}

function fetchTask(
    api: ProjectsApi,
    workspaceId: string,
    projectId: string,
    taskId: string,
    logger: Logger<unknown>,
): Promise<ProjectsTaskOutput | null> {
    const key = cacheKey(workspaceId, projectId, taskId);
    const cached = taskCache.get(key);
    if (cached) {
        return Promise.resolve(cached);
    }
    const existing = inflight.get(key);
    if (existing) {
        return existing;
    }
    const promise = api
        .projectsIdTasksTaskIdGet(workspaceId, projectId, taskId)
        .then((res) => {
            taskCache.set(key, res.data);
            return res.data;
        })
        .catch((err: unknown) => {
            logger.debug('failed to resolve task, shown as unknown', {
                error: describeError(err),
                projectId,
                taskId,
            });
            return null;
        })
        .finally(() => {
            inflight.delete(key);
        });
    inflight.set(key, promise);
    return promise;
}

interface ITaskProps {
    /**
     * The projects API client used to resolve the task identifier via
     * `projectsIdTasksTaskIdGet`.
     */
    api: ProjectsApi;
    /**
     * Additional CSS class names applied to the rendered element.
     */
    className?: string;
    /**
     * Identifier of the task to resolve.
     */
    id: string;
    /**
     * Identifier of the project the task belongs to.
     */
    projectId: string;
    /**
     * Identifier of the workspace the project belongs to.
     */
    workspaceId: string;
}

/**
 * Resolves a task identifier to its number and name (`#12 Name`) via the
 * provided projects API, and shows additional details (status state, due
 * date, parent task) on hover.
 *
 * Renders a {@link Skeleton} while loading, the resolved name on success, and
 * a muted-destructive "Unknown task" label when the resolution fails (e.g.
 * the task was deleted or moved).
 */
function Task({ api, className, id, projectId, workspaceId }: ITaskProps) {
    const { __, __p, locale } = useI18N();
    const { getLogger } = useLogger();
    const [task, setTask] = React.useState<ProjectsTaskOutput | null>(
        () => taskCache.get(cacheKey(workspaceId, projectId, id)) ?? null,
    );
    const [error, setError] = React.useState(false);

    React.useEffect(() => {
        const cached = taskCache.get(cacheKey(workspaceId, projectId, id));
        if (cached) {
            setTask(cached);
            setError(false);
            return;
        }
        setTask(null);
        setError(false);
        let cancelled = false;
        fetchTask(
            api,
            workspaceId,
            projectId,
            id,
            getLogger('@busypeople/ui/components/ui/task:fetchTask'),
        ).then((resolved) => {
            if (cancelled) return;
            if (resolved) {
                setTask(resolved);
            } else {
                setError(true);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [api, id, projectId, workspaceId, getLogger]);

    const loading = !task && !error;

    if (loading) {
        return (
            <Skeleton
                className={cn('h-4', 'inline-block', 'w-24', className)}
                data-slot="task-loading"
            />
        );
    }

    if (error || !task) {
        return (
            <span
                className={cn('text-destructive/80', className)}
                data-slot="task-unknown"
            >
                {__('Unknown task')}
            </span>
        );
    }

    const dueDate = task.due_date
        ? (DateTime.fromISO(task.due_date)
              .setLocale(locale?.luxonCode ?? 'en-US')
              .toLocaleString(DateTime.DATE_MED) ?? '')
        : '';
    // Closed: done without being completed (its completed_at is set too).
    const stateLabel = task.archived_at
        ? __('Archived')
        : task.closed
          ? __p('task-state', 'Closed')
          : task.completed_at
            ? __('Completed')
            : null;
    const StateIcon = task.archived_at
        ? Archive
        : task.closed
          ? CircleSlash
          : task.completed_at
            ? CheckCircle2
            : null;

    return (
        <HoverCard>
            <HoverCardTrigger asChild>
                <span className={cn(className)} data-slot="task">
                    <span
                        className={cn('opacity-60', 'tabular-nums')}
                        data-slot="task-number"
                    >
                        {__('#%d', task.number)}
                    </span>{' '}
                    <span>{task.name}</span>
                </span>
            </HoverCardTrigger>
            <HoverCardContent data-slot="task-card">
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    <span
                        className={cn('font-medium', 'text-sm')}
                        data-slot="task-card-name"
                    >
                        {task.name}
                    </span>
                    {task.parent_task && (
                        <div
                            className={cn(
                                'flex',
                                'gap-1.5',
                                'items-center',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                            data-slot="task-card-parent"
                        >
                            <ListTree className={cn('shrink-0', 'size-3.5')} />
                            {task.parent ? (
                                <span className={cn('truncate')}>
                                    {__(
                                        'in #%1$d %2$s',
                                        task.parent.number,
                                        task.parent.name,
                                    )}
                                </span>
                            ) : (
                                __('Subtask')
                            )}
                        </div>
                    )}
                    {stateLabel && StateIcon && (
                        <div
                            className={cn(
                                'flex',
                                'gap-1.5',
                                'items-center',
                                'text-xs',
                            )}
                            data-slot="task-card-state"
                        >
                            <StateIcon className={cn('size-3.5')} />
                            {stateLabel}
                        </div>
                    )}
                    {dueDate && (
                        <div
                            className={cn(
                                'flex',
                                'gap-1.5',
                                'items-center',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                            data-slot="task-card-due-date"
                        >
                            <CalendarDays className={cn('size-3.5')} />
                            {__('Due %s', dueDate)}
                        </div>
                    )}
                </div>
            </HoverCardContent>
        </HoverCard>
    );
}

export { Task, type ITaskProps };
