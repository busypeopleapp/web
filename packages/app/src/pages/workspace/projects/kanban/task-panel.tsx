import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';

import { useOpenTopic } from '@busypeople/app/pages/workspace/chats/use-open-topic';
import {
    CLOSED_COLUMN,
    type Status,
    statusColumnOf,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { useSubTasks } from '@busypeople/app/pages/workspace/projects/kanban/use-sub-tasks';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { useProjectOutlet } from '@busypeople/app/pages/workspace/projects/project-outlet';
import {
    projectPath,
    taskPath,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import { useTaskEvents } from '@busypeople/app/pages/workspace/projects/task-events';
import { SUB_TASKS_MAX } from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import { TaskComments } from '@busypeople/app/pages/workspace/projects/tasks/task-comments';
import { TaskNameForm } from '@busypeople/app/pages/workspace/projects/tasks/task-name-form';
import { TaskProperties } from '@busypeople/app/pages/workspace/projects/tasks/task-properties';
import { useTaskEdits } from '@busypeople/app/pages/workspace/projects/tasks/use-task-edits';
import { describeError } from '@busypeople/lib/error/describe';
import { subTaskProgress } from '@busypeople/lib/projects/sub-tasks';
import type { ProjectsTaskOutput } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { Document } from '@busypeople/ui/components/document';
import { Field, FieldTitle } from '@busypeople/ui/components/field';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import { SheetResizer } from '@busypeople/ui/components/sheet-resizer';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { SubTaskChecklist } from '@busypeople/ui/components/sub-task-checklist';
import { SubTaskProgress } from '@busypeople/ui/components/sub-tasks';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useBurst from '@busypeople/ui/hooks/realtime/use-burst';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useSheetWidth from '@busypeople/ui/hooks/sheet/use-width';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import {
    CircleSlash,
    ExternalLink,
    MessagesSquare,
    RotateCcw,
} from 'lucide-react';

interface ITaskPanelProps {
    onClose: () => void;
    /** Called with the task as the server returns it after each change. */
    onTaskChanged: (task: ProjectsTaskOutput) => void;
    projectId: string;
    /** Every status of the project, in workflow order. */
    statuses: Status[];
    /** The task to show; null closes the panel. */
    taskId: string | null;
    workspaceId: string;
}

/**
 * Side panel opened by a click on a board card: the task's title,
 * properties and description, each changed in place and saved right away
 * (see `useTaskEdits`), its subtasks when it has some, with a link to the
 * task page.
 *
 * Its left edge resizes it; the width is kept on this browser.
 *
 * Admins and project members edit the task, other members only see it.
 * The status list follows the status graph, like drag and drop.
 */
export const TaskPanel = ({
    onClose,
    onTaskChanged,
    projectId,
    statuses,
    taskId,
    workspaceId,
}: ITaskPanelProps) => {
    const { __, __p } = useI18N();
    const topic = useOpenTopic();
    // Opening the discussion creates or joins it: not in a read-only
    // workspace.
    const { readOnly } = useWorkspaceState();
    const { projects: projectsApi } = useAPI();
    const { getLogger } = useLogger();
    const { canAdmin, canEditTasks } = useProjectOutlet();
    const { slug: projectSlug } = useCurrentProject();

    const sheetWidth = useSheetWidth({
        defaultWidth: 512,
        open: taskId !== null,
        storageKey: 'busypeople-task-panel-width',
    });

    // The task as the server last returned it.
    const [loaded, setTask] = useState<ProjectsTaskOutput | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [editingName, setEditingName] = useState(false);

    const {
        add: addSubTask,
        error: subTasksError,
        load: loadSubTasks,
        subTasks,
        toggle: toggleSubTask,
    } = useSubTasks({
        onParentChanged: (parent) => {
            // Completed from a toast: another task may be shown by then.
            setTask((t) => (t?.id === parent.id ? parent : t));
            onTaskChanged(parent);
        },
        task: loaded,
    });
    // Read with the task, and again when its counts change (completed with
    // its subtasks).
    const loadedCount = loaded?.sub_tasks_count ?? 0;
    const loadedDoneCount = loaded?.sub_tasks_done_count ?? 0;
    useEffect(() => {
        if (loadedCount > 0) loadSubTasks();
    }, [loadSubTasks, loadedCount, /* effect dep */ loadedDoneCount]);
    // Changed by anyone, its first one included.
    const subTasksChanged = useBurst(loadSubTasks);
    useMissedChanges(subTasksChanged);
    useTaskEvents(projectId, (event) => {
        if (loaded && event.parentTask === loaded.id) subTasksChanged();
    });
    // Its counts follow the list, for the question asked before completing
    // it. A list cut at its maximum can't tell them.
    const task = useMemo(() => {
        if (!loaded || !subTasks || subTasks.length >= SUB_TASKS_MAX) {
            return loaded;
        }
        const { done, total } = subTaskProgress(subTasks);
        return {
            ...loaded,
            sub_tasks_count: total,
            sub_tasks_done_count: done,
        };
    }, [loaded, subTasks]);
    const hasSubTasks = subTasks ? subTasks.length > 0 : loadedCount > 0;

    const edits = useTaskEdits({
        onChanged: (changed) => {
            setTask(changed);
            onTaskChanged(changed);
        },
        // The parent is another card: the board updates it.
        onParentCompleted: onTaskChanged,
        projectId,
        task,
        workspaceId,
    });
    const { error } = edits;

    useEffect(() => {
        setTask(null);
        setLoadError(false);
        setEditingName(false);
        if (!taskId) return;
        let cancelled = false;
        projectsApi
            .projectsIdTasksTaskIdGet(workspaceId, projectId, taskId)
            .then((res) => {
                if (!cancelled) setTask(res.data);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/projects/kanban/task-panel:useEffect',
                ).debug('failed to load task in panel', {
                    error: describeError(err),
                    projectId,
                    taskId,
                });
                setLoadError(true);
            });
        return () => {
            cancelled = true;
        };
    }, [projectsApi, workspaceId, projectId, taskId, getLogger]);

    // Admins and project members edit the task.
    const canEdit = !!task && canEditTasks;

    return (
        <Sheet
            open={taskId !== null}
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
        >
            <SheetContent
                className={cn('overflow-y-auto')}
                style={{ maxWidth: 'none', width: sheetWidth.cssWidth }}
                onEscapeKeyDown={(e) => {
                    // Escape cancels the title or description edit, or the
                    // subtask being added, and keeps the panel open.
                    const target = e.target as HTMLElement | null;
                    if (
                        editingName ||
                        target?.closest(
                            '[contenteditable="true"], [data-slot="sub-task-quick-add"] input',
                        )
                    ) {
                        e.preventDefault();
                    }
                }}
                onInteractOutside={(e) => {
                    // A toast's button ("Complete #120") keeps it open.
                    const target = e.target as HTMLElement | null;
                    if (target?.closest('[data-sonner-toaster]')) {
                        e.preventDefault();
                    }
                }}
            >
                <SheetHeader className={cn('gap-3')}>
                    <Link
                        className={cn(
                            'flex',
                            'gap-1.5',
                            'hover:text-foreground',
                            'items-center',
                            'text-muted-foreground',
                            'text-sm',
                            'w-fit',
                        )}
                        to={
                            task
                                ? taskPath(projectSlug, task.number)
                                : projectPath(
                                      projectSlug,
                                      `tasks/${taskId ?? ''}`,
                                  )
                        }
                    >
                        <ExternalLink className={cn('size-4')} />
                        {__('Open task details')}
                    </Link>
                    {task && !readOnly && (
                        <div className={cn('flex', 'flex-col', 'gap-1')}>
                            <button
                                className={cn(
                                    'cursor-pointer',
                                    'flex',
                                    'gap-1.5',
                                    'hover:text-foreground',
                                    'items-center',
                                    'text-muted-foreground',
                                    'text-sm',
                                    'w-fit',
                                )}
                                disabled={topic.busy}
                                type="button"
                                onClick={() => topic.open(task.id)}
                            >
                                <MessagesSquare className={cn('size-4')} />
                                {__('Discuss')}
                            </button>
                            {topic.error && (
                                <p
                                    className={cn(
                                        'text-destructive',
                                        'text-xs',
                                    )}
                                    role="alert"
                                >
                                    {topic.error}
                                </p>
                            )}
                        </div>
                    )}
                    {task && editingName ? (
                        <TaskNameForm
                            className={cn('font-semibold', 'text-base')}
                            edits={edits}
                            projectId={projectId}
                            task={task}
                            workspaceId={workspaceId}
                            onDone={() => setEditingName(false)}
                        />
                    ) : (
                        <SheetTitle
                            className={cn(
                                canEdit && [
                                    '-mx-2',
                                    'cursor-text',
                                    'hover:bg-muted/50',
                                    'px-2',
                                    'py-1',
                                    'rounded-md',
                                ],
                            )}
                            onClick={
                                canEdit && task
                                    ? () => setEditingName(true)
                                    : undefined
                            }
                        >
                            {task ? (
                                <>
                                    <span
                                        className={cn(
                                            'font-normal',
                                            'opacity-50',
                                            'tabular-nums',
                                        )}
                                    >
                                        {__('#%d', task.number)}
                                    </span>{' '}
                                    {task.name}
                                    <ViaAppBadges
                                        className={cn('ml-2')}
                                        created={task.created_via_app}
                                        updated={task.updated_via_app}
                                    />
                                </>
                            ) : loadError ? (
                                __('Task')
                            ) : (
                                <Skeleton className={cn('h-6', 'w-2/3')} />
                            )}
                        </SheetTitle>
                    )}
                    <SheetDescription className={cn('sr-only')}>
                        {__(
                            'Change the task title, assignee, description and status.',
                        )}
                    </SheetDescription>
                </SheetHeader>

                <div
                    className={cn('flex', 'flex-col', 'gap-4', 'pb-4', 'px-4')}
                >
                    {loadError && (
                        <Alert variant="destructive">
                            <AlertTitle>{__('Error')}</AlertTitle>
                            <AlertDescription>
                                {__('Failed to load task.')}
                            </AlertDescription>
                        </Alert>
                    )}
                    {error && (
                        <Alert variant="destructive">
                            <AlertTitle>{__('Error')}</AlertTitle>
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}

                    {task && (
                        <div className={cn('flex', 'flex-col', 'gap-6')}>
                            <TaskProperties
                                canAdmin={canAdmin}
                                canEdit={canEdit}
                                edits={edits}
                                projectId={projectId}
                                statuses={statuses}
                                task={task}
                                workspaceId={workspaceId}
                            />

                            {canEdit && (
                                // Done without being completed: the card
                                // leaves the board. A closed task (seen
                                // until the panel closes) is reopened.
                                <Button
                                    className={cn('w-fit')}
                                    disabled={edits.saving}
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                        void edits.saveStatus(
                                            task.closed
                                                ? statusColumnOf(task)
                                                : CLOSED_COLUMN,
                                        )
                                    }
                                >
                                    {task.closed ? (
                                        <RotateCcw />
                                    ) : (
                                        <CircleSlash />
                                    )}
                                    {task.closed
                                        ? __('Reopen')
                                        : __p('task', 'Close')}
                                </Button>
                            )}

                            <Field>
                                <FieldTitle>{__('Description')}</FieldTitle>
                                {task.description_document ? (
                                    <Document
                                        canEdit={canEdit}
                                        documentId={task.description_document}
                                        key={task.description_document}
                                        placeholder={__('Add some details…')}
                                        profile="task_description"
                                        taskDefaults={
                                            // A subtask has none: its to-dos stay to-dos.
                                            task.parent_task
                                                ? false
                                                : {
                                                      parent: task.id,
                                                      project: task.project,
                                                  }
                                        }
                                        onTaskCreated={loadSubTasks}
                                    />
                                ) : (
                                    <p
                                        className={cn(
                                            'italic',
                                            'text-muted-foreground',
                                            'text-sm',
                                        )}
                                    >
                                        {__('No description.')}
                                    </p>
                                )}
                            </Field>

                            {hasSubTasks && (
                                <Field>
                                    <FieldTitle>
                                        {__('Subtasks')}
                                        <SubTaskProgress
                                            className={cn(
                                                'font-normal',
                                                'text-muted-foreground',
                                            )}
                                            done={
                                                task.sub_tasks_done_count ?? 0
                                            }
                                            total={task.sub_tasks_count ?? 0}
                                        />
                                    </FieldTitle>
                                    <SubTaskChecklist
                                        error={subTasksError}
                                        hideTitle
                                        renderName={(t) => (
                                            <Link
                                                className={cn(
                                                    'hover:underline',
                                                )}
                                                to={taskPath(
                                                    projectSlug,
                                                    t.number,
                                                )}
                                            >
                                                {t.name}
                                            </Link>
                                        )}
                                        subTasks={subTasks}
                                        onAdd={canEdit ? addSubTask : undefined}
                                        onToggle={
                                            canEdit ? toggleSubTask : undefined
                                        }
                                    />
                                </Field>
                            )}

                            <Field>
                                <FieldTitle>{__('Comments')}</FieldTitle>
                                <TaskComments
                                    canComment={canEditTasks}
                                    canModerate={canAdmin && canEditTasks}
                                    change={edits.change}
                                    key={task.id}
                                    projectId={projectId}
                                    taskId={task.id}
                                    workspaceId={workspaceId}
                                    onChangeDone={edits.clearChange}
                                />
                            </Field>
                        </div>
                    )}
                </div>
                {edits.dialog}
                <SheetResizer sheet={sheetWidth} />
            </SheetContent>
        </Sheet>
    );
};
