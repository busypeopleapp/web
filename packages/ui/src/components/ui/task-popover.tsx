import * as React from 'react';

import { isPastDue } from '@busypeople/lib/time/due';
import { DateTime } from '@busypeople/lib/time/types';
import { Button } from '@busypeople/ui/components/button';
import { Document } from '@busypeople/ui/components/document';
import { LabelChips } from '@busypeople/ui/components/label-chip';
import {
    Popover,
    PopoverAnchor,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useProjectMemberRole, {
    canEditProjectTasks,
} from '@busypeople/ui/hooks/projects/use-role';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { CircleCheck, ExternalLink, Pencil } from 'lucide-react';

/** A task's details, read once shown. */
function TaskDetails({ href, number }: { href: string; number: number }) {
    const { __, __p, locale } = useI18N();
    const { projects: api, workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const { linkComponent: Link } = useReferences();
    const workspaceId = workspace?.id ?? '';

    const { data, error } = useAPIQuery(
        async () => {
            const task = (
                await api.projectsTasksByNumberNumberGet(workspaceId, number)
            ).data;
            // Its status's and milestone's names; left out if unreadable.
            const [statuses, milestones] = await Promise.all([
                api
                    .projectsIdTaskStatusesGet(workspaceId, task.project)
                    .then((r) => r.data.list)
                    .catch(() => []),
                task.milestone
                    ? api
                          .projectsIdMilestonesGet(workspaceId, task.project)
                          .then((r) => r.data.list)
                          .catch(() => [])
                    : Promise.resolve([]),
            ]);
            return {
                data: {
                    milestone: milestones.find((m) => m.id === task.milestone),
                    status: statuses.find((s) => s.id === task.status),
                    task,
                },
            };
        },
        [api, number, workspaceId],
        '@busypeople/ui/components/ui/task-popover',
    );
    const role = useProjectMemberRole(data?.task.project);
    const { readOnly } = useWorkspaceState();
    // Whether its description holds nothing; null until known.
    const [describedEmpty, setDescribedEmpty] = React.useState<boolean | null>(
        null,
    );

    if (error) {
        return (
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__('This task can’t be shown.')}
            </p>
        );
    }
    if (!data) {
        return (
            <div className={cn('flex', 'flex-col', 'gap-2')}>
                <Skeleton className={cn('h-5', 'w-3/4')} />
                <Skeleton className={cn('h-4', 'w-1/2')} />
                <Skeleton className={cn('h-16', 'w-full')} />
            </div>
        );
    }

    const { milestone, status, task } = data;
    const done = !!task.completed_at || !!task.archived_at;
    const stateLabel = task.archived_at
        ? __p('task-state', 'Archived')
        : task.closed
          ? __p('task-state', 'Closed')
          : task.completed_at
            ? __p('task-state', 'Completed')
            : (status?.name ?? __('Todo'));
    const late = !done && isPastDue(task.due_date);
    // A read-only workspace: "Open", never "Edit".
    const canEdit = !readOnly && !task.archived_at && canEditProjectTasks(role);
    const row = (label: string, value: React.ReactNode) => (
        <div className={cn('contents')}>
            <dt className={cn('text-muted-foreground')}>{label}</dt>
            <dd className={cn('min-w-0')}>{value}</dd>
        </div>
    );
    const action = (
        <>
            {canEdit ? <Pencil aria-hidden /> : <ExternalLink aria-hidden />}
            {canEdit ? __('Edit') : __('Open')}
        </>
    );

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-3')}
            data-slot="task-popover"
        >
            <div className={cn('flex', 'gap-2', 'items-start')}>
                {task.completed_at && (
                    <CircleCheck
                        aria-hidden
                        className={cn('mt-0.5', 'shrink-0', 'size-4')}
                    />
                )}
                <h3 className={cn('font-semibold', 'leading-snug')}>
                    <span className={cn('opacity-60', 'tabular-nums')}>
                        {__('#%d', task.number)}
                    </span>{' '}
                    {task.name}
                </h3>
            </div>
            <dl
                className={cn(
                    'gap-x-3',
                    'gap-y-1.5',
                    'grid',
                    'grid-cols-[auto_1fr]',
                    'items-center',
                    'text-sm',
                )}
            >
                {row(
                    __p('task-property', 'Status'),
                    <span
                        className={cn('inline-flex', 'gap-1.5', 'items-center')}
                    >
                        {status?.color && !done && (
                            <span
                                aria-hidden
                                className={cn('rounded-full', 'size-2')}
                                style={{ backgroundColor: status.color }}
                            />
                        )}
                        {stateLabel}
                    </span>,
                )}
                {task.due_date &&
                    row(
                        __p('task-property', 'Due'),
                        <span className={cn(late && 'text-destructive')}>
                            {DateTime.fromISO(task.due_date)
                                .setLocale(locale?.luxonCode ?? 'en-US')
                                .toLocaleString(DateTime.DATE_MED)}
                            {late && ` · ${__('Overdue')}`}
                        </span>,
                    )}
                {task.assignee &&
                    row(
                        __p('task-property', 'Assignee'),
                        <User
                            api={workspacesApi}
                            id={task.assignee}
                            workspaceId={workspace?.id ?? ''}
                        />,
                    )}
                {task.sprint &&
                    row(
                        __p('task-property', 'Sprint'),
                        __('Sprint %d', task.sprint),
                    )}
                {milestone &&
                    row(__p('task-property', 'Milestone'), milestone.name)}
                {task.labels.length > 0 &&
                    row(
                        __p('labels', 'Labels'),
                        <LabelChips compact labels={task.labels} max={4} />,
                    )}
            </dl>
            {task.description_document && (
                // Shown once it holds something: an empty one stays out.
                <div
                    className={cn(
                        'border-t',
                        'max-h-48',
                        'overflow-y-auto',
                        'pt-2',
                        'text-sm',

                        describedEmpty !== false && 'hidden',
                    )}
                >
                    <Document
                        canEdit={false}
                        documentId={task.description_document}
                        profile="task_description"
                        onEmptyChange={setDescribedEmpty}
                    />
                </div>
            )}
            <div className={cn('flex', 'justify-end')}>
                <Button
                    asChild
                    size="sm"
                    variant={canEdit ? 'default' : 'outline'}
                >
                    {Link ? (
                        <Link href={href}>{action}</Link>
                    ) : (
                        <a href={href}>{action}</a>
                    )}
                </Button>
            </div>
        </div>
    );
}

interface ITaskPopoverProps {
    /**
     * Shown next to this element (an item clicked in a calendar); else
     * `children` opens it.
     */
    anchor?: HTMLElement | null;
    /** What opens it, when not anchored to an element. */
    children?: React.ReactElement;
    /** The task's page. */
    href: string;
    /** The task's number. */
    number: number;
    /** With `anchor`: closed (Escape, outside). */
    onOpenChange?: (open: boolean) => void;
    /** With `anchor`: shown. */
    open?: boolean;
}

/**
 * A task at a glance, from where it's shown (a calendar, a mention…): its
 * name, status, due date (red once its day is over), assignee, sprint,
 * milestone, labels and description, read when opened. "Edit" leads to its
 * page for those who can change it, "Open" for the others.
 */
function TaskPopover({
    anchor,
    children,
    href,
    number,
    onOpenChange,
    open,
}: ITaskPopoverProps) {
    const [shown, setShown] = React.useState(false);
    const isOpen = anchor === undefined ? shown : !!open;
    const change = (next: boolean) => {
        if (anchor === undefined) setShown(next);
        onOpenChange?.(next);
    };
    return (
        <Popover open={isOpen} onOpenChange={change}>
            {anchor === undefined ? (
                <PopoverTrigger asChild>{children}</PopoverTrigger>
            ) : (
                <PopoverAnchor virtualRef={{ current: anchor }} />
            )}
            <PopoverContent
                align="start"
                className={cn('max-w-[calc(100vw-2rem)]', 'w-96')}
                collisionPadding={16}
            >
                {isOpen && <TaskDetails href={href} number={number} />}
            </PopoverContent>
        </Popover>
    );
}

export { TaskPopover };
