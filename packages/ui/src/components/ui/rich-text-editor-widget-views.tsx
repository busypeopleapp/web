import { type ReactNode, useMemo, useState } from 'react';

import {
    isProjectWidget,
    type ITaskListConfig,
    type IWidgetFilter,
    rangeTotal,
    type TaskColumn,
    type TaskGroup,
    type WidgetKind,
    widgetRange,
    widgetTaskQuery,
} from '@busypeople/lib/documents/widgets';
import {
    isForbiddenError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import { readPages } from '@busypeople/lib/http/read-pages';
import { labelNamesById } from '@busypeople/lib/labels/items';
import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import type {
    ProjectsApi,
    ProjectsIdTasksGetOrderEnum,
} from '@busypeople/server/client/api';
import { UnavailableReference } from '@busypeople/ui/components/hidden-reference';
import { LabelChips } from '@busypeople/ui/components/label-chip';
import { ReferenceChip } from '@busypeople/ui/components/reference-chip';
import { CaptionButton } from '@busypeople/ui/components/rich-text-editor-caption';
import { WidgetDialog } from '@busypeople/ui/components/rich-text-editor-widget-dialog';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useReference, {
    useReferences,
} from '@busypeople/ui/hooks/references/use';
import useEditorEditable from '@busypeople/ui/hooks/use-editor-editable';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { type NodeViewProps, NodeViewWrapper } from '@tiptap/react';
import { Lock, Settings2 } from 'lucide-react';

/** Up to how many tasks are counted by a count widget. */
const COUNTED = 500;

/** Whether an error means the reader can't see what's shown. */
const noAccess = (error: unknown) =>
    !!error && (isNotFoundError(error) || isForbiddenError(error));

/**
 * A widget: a project's or a task's data, read with the reader's rights
 * ("no access" otherwise), its settings changed while editing. Never read
 * for a reader outside the workspace.
 */
export function WidgetView({ editor, node, updateAttributes }: NodeViewProps) {
    const { __ } = useI18N();
    const editable = useEditorEditable(editor);
    const { hidden } = useReferences();
    const [editing, setEditing] = useState(false);
    const kind = node.attrs.kind as WidgetKind;
    const target = node.attrs.target as string;
    const config = (node.attrs.config ?? {}) as Record<string, unknown>;

    return (
        <NodeViewWrapper
            className={cn(
                'bg-card',
                'border',
                'my-2',
                'p-3',
                'relative',
                'rounded-lg',
                'text-sm',
            )}
            contentEditable={false}
            data-drag-handle=""
            data-kind={kind}
            data-slot="rich-text-editor-widget"
        >
            {editable && (
                <CaptionButton
                    attrs={node.attrs}
                    className={cn('absolute', 'right-9', 'top-2')}
                    onSave={updateAttributes}
                />
            )}
            {editable && (
                <button
                    aria-label={__('Widget settings')}
                    className={cn(
                        'absolute',
                        'hover:bg-muted',
                        'p-1',
                        'right-2',
                        'rounded-sm',
                        'text-muted-foreground',
                        'top-2',
                    )}
                    title={__('Widget settings')}
                    type="button"
                    onClick={() => setEditing(true)}
                >
                    <Settings2 className={cn('size-4')} />
                </button>
            )}
            {hidden ? (
                <UnavailableReference>
                    {__('Data of the workspace, not shown here')}
                </UnavailableReference>
            ) : (
                <WidgetBody config={config} kind={kind} target={target} />
            )}
            {editing && (
                <WidgetDialog
                    initial={{ config, kind, target }}
                    open
                    onOpenChange={(open) => !open && setEditing(false)}
                    onSave={(attrs) => updateAttributes(attrs)}
                />
            )}
        </NodeViewWrapper>
    );
}

interface IBodyProps {
    config: Record<string, unknown>;
    kind: WidgetKind;
    target: string;
}

/** What a widget shows, by kind. */
function WidgetBody({ config, kind, target }: IBodyProps) {
    switch (kind) {
        case 'project.card':
            return <ProjectCard project={target} />;
        case 'project.progress':
            return (
                <ProjectProgress
                    by={config.by === 'milestones' ? 'milestones' : 'tasks'}
                    project={target}
                />
            );
        case 'project.taskCounts':
            return (
                <TaskCounts
                    filter={(config.filter ?? {}) as IWidgetFilter}
                    groupBy={(config.groupBy as TaskGroup) ?? 'status'}
                    project={target}
                />
            );
        case 'project.taskList':
            return (
                <TaskList config={config as ITaskListConfig} project={target} />
            );
        case 'task.card':
            return <TaskCard task={target} />;
        case 'task.progress':
        case 'task.taskList':
            return <OfTask config={config} kind={kind} task={target} />;
    }
}

/** A widget's title line. */
function Title({ children }: { children: ReactNode }) {
    return (
        <div
            className={cn(
                'font-medium',
                'mb-2',
                'pr-8',
                'text-muted-foreground',
                'text-xs',
            )}
        >
            {children}
        </div>
    );
}

/** What the reader can't see: said, nothing else. */
function NoAccess({ kind }: { kind: WidgetKind }) {
    const { __ } = useI18N();
    return (
        <p
            className={cn(
                'flex',
                'gap-2',
                'items-center',
                'text-muted-foreground',
            )}
            data-slot="rich-text-editor-widget-no-access"
        >
            <Lock className={cn('size-4')} />
            {isProjectWidget(kind)
                ? __("You don't have access to this project.")
                : __("You don't have access to this task.")}
        </p>
    );
}

const Loading = () => <Skeleton className={cn('h-6', 'w-full')} />;

function ProjectCard({ project }: { project: string }) {
    const value = useReference('project', project);
    if (value?.restricted || value?.deleted) {
        return <NoAccess kind="project.card" />;
    }
    return (
        <div className={cn('flex', 'items-center')}>
            <ReferenceChip
                className={cn('text-sm')}
                id={project}
                kind="project"
            />
        </div>
    );
}

function TaskCard({ task }: { task: string }) {
    const { __ } = useI18N();
    const value = useReference('task', task);
    if (value?.restricted || value?.deleted) {
        return <NoAccess kind="task.card" />;
    }
    return (
        <div className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}>
            <ReferenceChip className={cn('text-sm')} id={task} kind="task" />
            {value?.assignee && (
                <ReferenceChip id={value.assignee} kind="member" />
            )}
            {value?.due_date && (
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    {__(
                        'Due %s',
                        new Date(value.due_date).toLocaleDateString(),
                    )}
                </span>
            )}
        </div>
    );
}

/** A bar: done out of total. */
function Progress({ done, total }: { done: number; total: number }) {
    const { __ } = useI18N();
    const ratio = total ? done / total : 0;
    return (
        <div className={cn('flex', 'flex-col', 'gap-1')}>
            <div
                aria-valuemax={total}
                aria-valuemin={0}
                aria-valuenow={done}
                className={cn(
                    'bg-muted',
                    'h-2',
                    'overflow-hidden',
                    'rounded-full',
                )}
                role="progressbar"
            >
                <div
                    className={cn('bg-primary', 'h-full')}
                    style={{ width: `${Math.round(ratio * 100)}%` }}
                />
            </div>
            <span className={cn('text-muted-foreground', 'text-xs')}>
                {__(
                    '%s of %s done (%s%%)',
                    done,
                    total,
                    Math.round(ratio * 100),
                )}
            </span>
        </div>
    );
}

function ProjectProgress({
    by,
    project,
}: {
    by: 'milestones' | 'tasks';
    project: string;
}) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const { data, error } = useAPIQuery(
        async () => {
            if (by === 'milestones') {
                const res = await api.projectsIdMilestonesGet(
                    workspaceId,
                    project,
                );
                return {
                    data: {
                        done: res.data.list.filter((m) => m.completed_at)
                            .length,
                        total: res.data.list.length,
                    },
                };
            }
            const [all, done] = await Promise.all([
                listProjectTasks(api, workspaceId, project, {
                    completed: true,
                    range: 'items=0-0',
                }),
                listProjectTasks(api, workspaceId, project, {
                    completedOnly: true,
                    range: 'items=0-0',
                }),
            ]);
            return {
                data: {
                    done: rangeTotal(done.headers, done.data.list.length),
                    total: rangeTotal(all.headers, all.data.list.length),
                },
            };
        },
        [api, by, project, workspaceId],
        '@busypeople/ui/components/ui/rich-text-editor-widget-views:progress',
    );
    if (noAccess(error)) return <NoAccess kind="project.progress" />;
    return (
        <>
            <Title>
                {by === 'milestones' ? __('Milestones done') : __('Tasks done')}
            </Title>
            <ProjectCard project={project} />
            <div className={cn('mt-2')}>
                {data ? (
                    <Progress done={data.done} total={data.total} />
                ) : (
                    <Loading />
                )}
            </div>
        </>
    );
}

/** A task's own widgets: its subtasks' progress or list, in its project. */
function OfTask({
    config,
    kind,
    task,
}: {
    config: Record<string, unknown>;
    kind: 'task.progress' | 'task.taskList';
    task: string;
}) {
    const value = useReference('task', task);
    if (value?.restricted || value?.deleted) return <NoAccess kind={kind} />;
    if (!value?.project) return <Loading />;
    return kind === 'task.progress' ? (
        <TaskProgress project={value.project} task={task} />
    ) : (
        <TaskList
            config={config as ITaskListConfig}
            parentTask={task}
            project={value.project}
        />
    );
}

function TaskProgress({ project, task }: { project: string; task: string }) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const { data, error } = useAPIQuery(
        async () => {
            const [all, done] = await Promise.all([
                listProjectTasks(api, workspaceId, project, {
                    completed: true,
                    parentTask: task,
                    range: 'items=0-0',
                }),
                listProjectTasks(api, workspaceId, project, {
                    completedOnly: true,
                    parentTask: task,
                    range: 'items=0-0',
                }),
            ]);
            return {
                data: {
                    done: rangeTotal(done.headers, done.data.list.length),
                    total: rangeTotal(all.headers, all.data.list.length),
                },
            };
        },
        [api, project, task, workspaceId],
        '@busypeople/ui/components/ui/rich-text-editor-widget-views:task-progress',
    );
    if (noAccess(error)) return <NoAccess kind="task.progress" />;
    return (
        <>
            <Title>{__('Subtasks done')}</Title>
            <TaskCard task={task} />
            <div className={cn('mt-2')}>
                {data ? (
                    <Progress done={data.done} total={data.total} />
                ) : (
                    <Loading />
                )}
            </div>
        </>
    );
}

/**
 * A widget filter as the tasks route's query. An old filter's tag ids
 * become labels once the project's value names are read.
 */
async function taskQueryOf(
    api: ProjectsApi,
    workspaceId: string,
    project: string,
    filter: IWidgetFilter | undefined,
) {
    if (!filter?.tag?.length || filter.labels) return widgetTaskQuery(filter);
    const labels = await api.projectsIdLabelsGet(workspaceId, project);
    return widgetTaskQuery(
        filter,
        labelNamesById(
            labels.data.list.map((c) => ({ ...c, values: c.values ?? [] })),
        ),
    );
}

/** A project's statuses and milestones, by id: to name them. */
function useProjectNames(project: string, wanted: boolean) {
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const { data } = useAPIQuery(
        async () => {
            if (!wanted) return { data: null };
            const [statuses, milestones] = await Promise.all([
                api.projectsIdTaskStatusesGet(workspaceId, project),
                api.projectsIdMilestonesGet(workspaceId, project),
            ]);
            const names = (list: { id: string; name: string }[]) =>
                new Map(list.map((i) => [i.id, i.name]));
            return {
                data: {
                    milestones: names(milestones.data.list),
                    statuses: names(statuses.data.list),
                },
            };
        },
        [api, project, wanted, workspaceId],
        '@busypeople/ui/components/ui/rich-text-editor-widget-views:names',
    );
    return data;
}

function TaskCounts({
    filter,
    groupBy,
    project,
}: {
    filter: IWidgetFilter;
    groupBy: TaskGroup;
    project: string;
}) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const filterKey = JSON.stringify(filter);
    const { data, error } = useAPIQuery(
        async () => {
            const query = await taskQueryOf(api, workspaceId, project, filter);
            const pages = await readPages(
                (range) =>
                    listProjectTasks(api, workspaceId, project, {
                        ...query,
                        range,
                    }),
                COUNTED,
                (res) => res.data.list,
            );
            return { data: { list: pages.flatMap((res) => res.data.list) } };
        },
        [api, filterKey, project, workspaceId],
        '@busypeople/ui/components/ui/rich-text-editor-widget-views:counts',
    );
    const names = useProjectNames(project, groupBy !== 'assignee');
    const groups = useMemo(() => {
        const counts = new Map<null | string, number>();
        for (const task of data?.list ?? []) {
            const key = task[groupBy] ?? null;
            counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        return [...counts.entries()].sort((a, b) => b[1] - a[1]);
    }, [data, groupBy]);

    if (noAccess(error)) return <NoAccess kind="project.taskCounts" />;
    if (!data) return <Loading />;
    const max = Math.max(1, ...groups.map(([, n]) => n));
    const label = (key: null | string): ReactNode => {
        if (key === null) {
            return groupBy === 'assignee'
                ? __('Unassigned')
                : groupBy === 'milestone'
                  ? __('No milestone')
                  : __('No status');
        }
        if (groupBy === 'assignee')
            return <ReferenceChip id={key} kind="member" />;
        return (
            (groupBy === 'status' ? names?.statuses : names?.milestones)?.get(
                key,
            ) ?? '…'
        );
    };
    return (
        <>
            <Title>
                {groupBy === 'assignee'
                    ? __('Tasks by assignee')
                    : groupBy === 'milestone'
                      ? __('Tasks by milestone')
                      : __('Tasks by status')}
            </Title>
            {groups.length === 0 ? (
                <p className={cn('text-muted-foreground')}>{__('No tasks.')}</p>
            ) : (
                <ul className={cn('flex', 'flex-col', 'gap-1.5')}>
                    {groups.map(([key, count]) => (
                        <li
                            className={cn(
                                'gap-2',
                                'grid',
                                'grid-cols-[10rem_1fr_auto]',
                                'items-center',
                            )}
                            key={key ?? 'none'}
                        >
                            <span className={cn('truncate')}>{label(key)}</span>
                            <span
                                className={cn(
                                    'bg-muted',
                                    'h-2',
                                    'rounded-full',
                                )}
                            >
                                <span
                                    className={cn(
                                        'bg-primary',
                                        'block',
                                        'h-full',
                                        'rounded-full',
                                    )}
                                    style={{ width: `${(count / max) * 100}%` }}
                                />
                            </span>
                            <span
                                className={cn(
                                    'tabular-nums',
                                    'text-muted-foreground',
                                )}
                            >
                                {count}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}

/** A task's milestone and sprint: its own, or its parent's (a sub-task). */
interface IPlanning {
    /** Taken from this parent task (its number). */
    from?: number;
    milestone: null | string;
    sprint: null | number;
}

/** What a listed task holds of its planning. */
interface IPlanned {
    milestone?: null | string;
    number: number;
    parent_task?: null | string;
    sprint?: null | number;
}

/**
 * The planning of listed tasks: a sub-task follows its parent (it has no
 * milestone or sprint of its own), read when not listed too.
 */
function usePlanning(project: string, tasks: (IPlanned & { id: string })[]) {
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const listed = new Map(tasks.map((t) => [t.id, t]));
    const missing = [
        ...new Set(
            tasks
                .map((t) => t.parent_task)
                .filter((id): id is string => !!id && !listed.has(id)),
        ),
    ].sort();
    const key = missing.join(',');
    const { data: parents } = useAPIQuery(
        async () => {
            const read = await Promise.all(
                (key ? key.split(',') : []).map((id) =>
                    api
                        .projectsIdTasksTaskIdGet(workspaceId, project, id)
                        .then((r) => [id, r.data as IPlanned] as const)
                        .catch(() => null),
                ),
            );
            return {
                data: new Map(
                    read.filter((e): e is NonNullable<typeof e> => !!e),
                ),
            };
        },
        [api, key, project, workspaceId],
        '@busypeople/ui/components/ui/rich-text-editor-widget-views:parents',
    );
    return (task: IPlanned): IPlanning => {
        if (!task.parent_task) {
            return {
                milestone: task.milestone ?? null,
                sprint: task.sprint ?? null,
            };
        }
        const parent =
            listed.get(task.parent_task) ?? parents?.get(task.parent_task);
        return {
            from: parent?.number,
            milestone: parent?.milestone ?? null,
            sprint: parent?.sprint ?? null,
        };
    };
}

/** A task's milestone and sprint, said to come from its parent if so. */
function TaskPlanning({
    milestones,
    planning,
}: {
    milestones?: ReadonlyMap<string, string>;
    planning: IPlanning;
}) {
    const { __ } = useI18N();
    const parts = [
        planning.milestone
            ? (milestones?.get(planning.milestone) ?? '…')
            : null,
        planning.sprint ? __('Sprint %d', planning.sprint) : null,
    ].filter(Boolean);
    if (!parts.length) return null;
    return (
        <span
            className={cn('text-muted-foreground', 'text-xs')}
            data-slot="rich-text-editor-widget-task-planning"
            title={
                planning.from
                    ? __('From its parent task #%d', planning.from)
                    : undefined
            }
        >
            {parts.join(' · ')}
            {planning.from && (
                <span className={cn('sr-only')}>
                    {` (${__('From its parent task #%d', planning.from)})`}
                </span>
            )}
        </span>
    );
}

function TaskList({
    config,
    parentTask,
    project,
}: {
    config: ITaskListConfig;
    parentTask?: string;
    project: string;
}) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const columns: TaskColumn[] = config.columns ?? [];
    const configKey = JSON.stringify(config);
    const { data, error } = useAPIQuery(
        async () =>
            listProjectTasks(api, workspaceId, project, {
                ...(await taskQueryOf(
                    api,
                    workspaceId,
                    project,
                    config.filter,
                )),
                order: (config.order ??
                    'position') as ProjectsIdTasksGetOrderEnum,
                orderDesc: config.orderDesc ?? false,
                parentTask: parentTask ?? undefined,
                range: widgetRange(config.limit),
            }),
        [api, configKey, parentTask, project, workspaceId],
        '@busypeople/ui/components/ui/rich-text-editor-widget-views:list',
    );
    const names = useProjectNames(
        project,
        columns.some((c) => c === 'status' || c === 'milestone'),
    );
    const planning = usePlanning(
        project,
        columns.includes('milestone') ? (data?.list ?? []) : [],
    );

    if (noAccess(error)) {
        return (
            <NoAccess
                kind={parentTask ? 'task.taskList' : 'project.taskList'}
            />
        );
    }
    return (
        <>
            <Title>{parentTask ? __('Subtasks') : __('Tasks')}</Title>
            {!data ? (
                <Loading />
            ) : data.list.length === 0 ? (
                <p className={cn('text-muted-foreground')}>{__('No tasks.')}</p>
            ) : (
                <ul className={cn('divide-y', 'flex', 'flex-col')}>
                    {data.list.map((task) => (
                        <li
                            className={cn(
                                'flex',
                                'flex-wrap',
                                'gap-2',
                                'items-center',
                                'py-1.5',
                            )}
                            data-slot="rich-text-editor-widget-task"
                            key={task.id}
                        >
                            <ReferenceChip id={task.id} kind="task" />
                            {columns.includes('status') && task.status && (
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {names?.statuses.get(task.status) ?? '…'}
                                </span>
                            )}
                            {columns.includes('assignee') && task.assignee && (
                                <ReferenceChip
                                    id={task.assignee}
                                    kind="member"
                                />
                            )}
                            {columns.includes('due') && task.due_date && (
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {__(
                                        'Due %s',
                                        new Date(
                                            task.due_date,
                                        ).toLocaleDateString(),
                                    )}
                                </span>
                            )}
                            {columns.includes('milestone') && (
                                <TaskPlanning
                                    milestones={names?.milestones}
                                    planning={planning(task)}
                                />
                            )}
                            {/* Saved before labels: `tags`. */}
                            {(columns.includes('labels') ||
                                (columns as string[]).includes('tags')) &&
                                !!task.labels?.length && (
                                    <LabelChips
                                        compact
                                        labels={task.labels}
                                        max={3}
                                    />
                                )}
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}
