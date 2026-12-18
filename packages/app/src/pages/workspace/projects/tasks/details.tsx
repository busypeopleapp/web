import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';

import { useOpenTopic } from '@busypeople/app/pages/workspace/chats/use-open-topic';
import { useBlockFocus } from '@busypeople/app/pages/workspace/docs/use-block-focus';
import { documentPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import { useStatusesActivityTexts } from '@busypeople/app/pages/workspace/projects/activity-statuses';
import {
    CLOSED_COLUMN,
    COMPLETED_COLUMN,
    statusColumnOf,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { useProjectLabels } from '@busypeople/app/pages/workspace/projects/labels/context';
import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import {
    projectPath,
    taskPath,
    taskShortPath,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import type { TaskThread } from '@busypeople/app/pages/workspace/projects/tasks/comment-threads';
import {
    taskCreateFormSchema,
    taskCreateFormValues,
    toTaskPostInput,
} from '@busypeople/app/pages/workspace/projects/tasks/create-schema';
import type { TaskCreateFormValues } from '@busypeople/app/pages/workspace/projects/tasks/create-schema';
import { TaskComments } from '@busypeople/app/pages/workspace/projects/tasks/task-comments';
import { TaskNameForm } from '@busypeople/app/pages/workspace/projects/tasks/task-name-form';
import { TaskProperties } from '@busypeople/app/pages/workspace/projects/tasks/task-properties';
import { parseTaskRef } from '@busypeople/app/pages/workspace/projects/tasks/task-ref';
import { useMoveTask } from '@busypeople/app/pages/workspace/projects/tasks/use-move-task';
import { useTaskEdits } from '@busypeople/app/pages/workspace/projects/tasks/use-task-edits';
import { useTaskPalette } from '@busypeople/app/pages/workspace/projects/tasks/use-task-palette';
import { useTaskThreads } from '@busypeople/app/pages/workspace/projects/tasks/use-task-threads';
import {
    canEditProjectTasks,
    useProjectRole,
} from '@busypeople/app/pages/workspace/projects/use-project-admin';
import {
    useProjectBreadcrumb,
    useProjectPage,
} from '@busypeople/app/pages/workspace/projects/use-project-page';
import { todoHash } from '@busypeople/lib/documents/blocks';
import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import { canMoveUnder } from '@busypeople/lib/projects/sub-tasks';
import { DateTime } from '@busypeople/lib/time/types';
import {
    ProjectsIdTasksGetOrderEnum,
    type ProjectsProjectActivityOutputParent,
    type ProjectsTaskOutput,
    type StatusesrestTaskStatusOutput,
    type WorkspacesApi,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { CommentItem } from '@busypeople/ui/components/comment';
import { Document } from '@busypeople/ui/components/document';
import {
    Form,
    FormDatePicker,
    FormField,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { LabelChips } from '@busypeople/ui/components/label-chip';
import {
    type IParentCandidate,
    MoveUnderDialog,
} from '@busypeople/ui/components/move-under-dialog';
import { RichTextEditor } from '@busypeople/ui/components/rich-text-editor';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User } from '@busypeople/ui/components/user';
import {
    ViaAppBadge,
    ViaAppBadges,
} from '@busypeople/ui/components/via-app-badge';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useHeader from '@busypeople/ui/hooks/header/use';
import type { GetFunc } from '@busypeople/ui/hooks/i18n/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRelativeTime from '@busypeople/ui/hooks/i18n/use-relative-time';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import type { Workspace } from '@busypeople/ui/hooks/workspace/context';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import {
    Archive,
    ArchiveRestore,
    Check,
    CircleSlash,
    FileText,
    IndentDecrease,
    IndentIncrease,
    MessagesSquare,
    Pencil,
    Plus,
    RotateCcw,
    X,
} from 'lucide-react';

type Status = StatusesrestTaskStatusOutput;

const ACTIVITIES_PAGE_SIZE = 10;
const SUBTASKS_LIMIT = 100;
/** Tasks offered to move one under. */
const PARENTS_SHOWN = 8;

function buildTaskActivityLabel(
    __: GetFunc,
    subject: 'task' | 'sub_task',
    action: string,
    details: string | null | undefined,
    parent?: null | ProjectsProjectActivityOutputParent,
    // What it left when moved under a parent (recorded since lately).
    previous: {
        milestone?: null | string;
        sprint?: null | number;
        /** A status change's statuses, by name: none for older ones. */
        status?: null | { from: string; to: string };
    } = {},
): string {
    // A move: the subject is its new kind, `parent` where it went.
    if (action === 'update' && details === 'parent') {
        if (subject === 'task') return __('made this a task of its own');
        return parent?.number
            ? __(
                  'moved this task under #%1$d %2$s',
                  parent.number,
                  parent.name ?? '',
              )
            : __('moved this task under a deleted task');
    }
    if (subject === 'sub_task') {
        switch (action) {
            case 'create':
                return __('created this subtask');
            case 'update':
                switch (details) {
                    case 'description':
                        return __("updated this subtask's description");
                    case 'status':
                        return previous.status
                            ? __(
                                  'moved this subtask from %1$s to %2$s',
                                  previous.status.from,
                                  previous.status.to,
                              )
                            : __("updated this subtask's status");
                    case 'due_date':
                        return __("updated this subtask's due date");
                    case 'assignee':
                        return __("updated this subtask's assignee");
                    case 'labels':
                        return __("updated this subtask's labels");
                    // Moved under a parent: it leaves them.
                    case 'milestone':
                        return previous.milestone
                            ? __(
                                  'took this subtask out of the milestone %s',
                                  previous.milestone,
                              )
                            : __('took this subtask out of its milestone');
                    case 'sprint':
                        return previous.sprint
                            ? __(
                                  'took this subtask out of sprint %d',
                                  previous.sprint,
                              )
                            : __('took this subtask out of its sprint');
                }
                return __('updated this subtask');
            case 'archive':
                return details === 'unarchived'
                    ? __('unarchived this subtask')
                    : __('archived this subtask');
            case 'comment':
                return __('commented on this subtask');
            case 'complete':
                return details === 'reopened'
                    ? __('reopened this subtask')
                    : __('completed this subtask');
            // Done without being completed.
            case 'close':
                return details === 'reopened'
                    ? __('reopened this subtask')
                    : __('closed this subtask');
        }
        return '';
    }
    switch (action) {
        case 'create':
            return __('created this task');
        case 'update':
            switch (details) {
                case 'description':
                    return __("updated this task's description");
                case 'status':
                    return previous.status
                        ? __(
                              'moved this task from %1$s to %2$s',
                              previous.status.from,
                              previous.status.to,
                          )
                        : __("updated this task's status");
                case 'due_date':
                    return __("updated this task's due date");
                case 'assignee':
                    return __("updated this task's assignee");
                case 'milestone':
                    return __("updated this task's milestone");
                case 'sprint':
                    return __("updated this task's sprint");
                case 'labels':
                    return __("updated this task's labels");
            }
            return __('updated this task');
        case 'archive':
            return details === 'unarchived'
                ? __('unarchived this task')
                : __('archived this task');
        case 'comment':
            return __('commented on this task');
        case 'complete':
            return details === 'reopened'
                ? __('reopened this task')
                : __('completed this task');
        case 'close':
            return details === 'reopened'
                ? __('reopened this task')
                : __('closed this task');
    }
    return '';
}

const TaskDetails = ({ taskId }: { taskId: string }) => {
    const { __, __n, __p, locale } = useI18N();
    // A mention's notification leads to its block.
    useBlockFocus();
    const ago = useRelativeTime();
    const {
        project: currentProject,
        projectId: id,
        slug: projectSlug,
        statusesRound,
    } = useCurrentProject();
    const { projects: projectsApi, workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const { getLogger } = useLogger();

    const [version, setVersion] = useState(0);
    const refresh = useCallback(() => setVersion((v) => v + 1), []);
    // A subtask made from a description's to-do: its card and the
    // activity read again, not the task (its description's draft, which
    // holds the link, would be lost).
    const [subtasksRound, setSubtasksRound] = useState(0);
    const subtaskCreated = useCallback(
        () => setSubtasksRound((r) => r + 1),
        [],
    );
    // A property changed here: its history read again.
    const [historyRound, setHistoryRound] = useState(0);
    const [editingName, setEditingName] = useState(false);
    // The comment thread a link leads to (a notification, the history).
    const [searchParams, setSearchParams] = useSearchParams();
    const focusedThread = searchParams.get('thread');
    const showThread = useCallback(
        (thread: string) =>
            setSearchParams(
                (params) => {
                    params.set('thread', thread);
                    return params;
                },
                { replace: true },
            ),
        [setSearchParams],
    );

    const { data: statusesData } = useAPIQuery(
        () => projectsApi.projectsIdTaskStatusesGet(workspaceId, id ?? ''),
        [projectsApi, workspaceId, id, /* effect dep */ statusesRound],
        '@busypeople/app/pages/workspace/projects/tasks/details:statuses',
    );
    const statuses: Status[] = useMemo(
        () => statusesData?.list ?? [],
        [statusesData],
    );

    const { data: loaded, error: taskError } = useAPIQuery<ProjectsTaskOutput>(
        () =>
            projectsApi.projectsIdTasksTaskIdGet(workspaceId, id ?? '', taskId),
        // Statuses replaced: the task may be back to todo.
        [projectsApi, workspaceId, id, taskId, version, statusesRound],
        '@busypeople/app/pages/workspace/projects/tasks/details:task',
    );
    // The task as the last change here returned it, until read again.
    const [changed, setChanged] = useState<null | {
        base: null | ProjectsTaskOutput | undefined;
        task: ProjectsTaskOutput;
    }>(null);
    const task = changed && changed.base === loaded ? changed.task : loaded;

    const [parentTask, setParentTask] = useState<null | ProjectsTaskOutput>(
        null,
    );
    useEffect(() => {
        if (!workspaceId || !id || !task?.parent_task) {
            setParentTask(null);
            return;
        }
        let cancelled = false;
        projectsApi
            .projectsIdTasksTaskIdGet(workspaceId, id, task.parent_task)
            .then((res) => {
                if (!cancelled) setParentTask(res.data);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/projects/tasks/details:useEffect',
                ).warn(
                    'failed to load parent task, back link goes to the task list',
                    {
                        error: describeError(err),
                        parentTaskId: task.parent_task,
                        projectId: id,
                    },
                );
                setParentTask(null);
            });
        return () => {
            cancelled = true;
        };
    }, [workspaceId, id, task?.parent_task, projectsApi, getLogger]);

    // Admins and project members edit it, everyone else views it (an
    // archived project: no one).
    const role = useProjectRole(id);
    const canEdit = canEditProjectTasks(role);

    const edits = useTaskEdits({
        onChanged: (next) => {
            setChanged({ base: loaded, task: next });
            setHistoryRound((r) => r + 1);
        },
        onParentCompleted: setParentTask,
        parentDone: !!parentTask?.completed_at,
        projectId: id ?? '',
        task: task ?? null,
        workspaceId,
    });

    // The task's actions in the palette (>), and the task as recent.
    const { categories: labelCategories } = useProjectLabels();
    useTaskPalette({
        canEdit,
        edits,
        labels: labelCategories,
        project: currentProject
            ? { name: currentProject.name, slug: projectSlug }
            : null,
        statuses,
        task,
    });

    // A subtask's parent, as the task answers it (its page, its name).
    const parent = task?.parent ?? null;

    // The pages it came from: a to-do there is linked to it.
    const todoPages = task?.todo_pages ?? [];

    // Moving it under another task, or out of its parent.
    const moveTask = useMoveTask();
    const [moveOpen, setMoveOpen] = useState(false);
    const searchParents = useCallback(
        async (query: string): Promise<IParentCandidate[]> => {
            if (!workspaceId || !id || !task) return [];
            const number = /^#?(\d+)$/.exec(query)?.[1];
            const found = number
                ? await projectsApi
                      .projectsTasksByNumberNumberGet(
                          workspaceId,
                          Number(number),
                      )
                      .then((res) =>
                          res.data.project === id ? [res.data] : [],
                      )
                      .catch(() => [])
                : (
                      await listProjectTasks(projectsApi, workspaceId, id, {
                          name: query || undefined,
                          range: `items=0-${PARENTS_SHOWN - 1}`,
                          topLevelOnly: true,
                      })
                  ).data.list;
            return found.filter((t) => canMoveUnder(task, t));
        },
        [workspaceId, id, task, projectsApi],
    );
    const { milestones } = useProjectMilestones();
    const moveUnder = async (to: IParentCandidate) => {
        if (!task) return false;
        const moved = await moveTask(task, { parentTask: to.id });
        if (moved) refresh();
        return !!moved;
    };
    const makeTopLevel = async () => {
        if (!task) return;
        if (await moveTask(task, { parentTask: null })) refresh();
    };
    // A task with subtasks stays top-level: one level only.
    const canMove = canEdit && !!task && (task.sub_tasks_count ?? 0) === 0;
    const leaves =
        task && !task.parent_task
            ? {
                  milestone: task.milestone
                      ? milestones.find((m) => m.id === task.milestone)?.name
                      : undefined,
                  sprint: task.sprint ?? undefined,
              }
            : undefined;

    const topic = useOpenTopic();
    // Opening the chat creates or joins it: not in a read-only workspace.
    const { readOnly } = useWorkspaceState();
    // The header as chosen for every page. Full, it shows the task's title
    // (renamed from its action); slim, the page shows it, renamed in place.
    const { compact } = useHeader();
    const projectCrumbs = useProjectBreadcrumb();
    useProjectPage({
        // Renaming it (full header); the task's chat; moving it in or out
        // of a parent.
        actions: task
            ? [
                  ...(canEdit && !compact
                      ? [
                            {
                                icon: Pencil,
                                label: __('Rename the task'),
                                onClick: () => setEditingName(true),
                            },
                        ]
                      : []),
                  ...(readOnly
                      ? []
                      : [
                            {
                                icon: MessagesSquare,
                                label: __('Discuss'),
                                onClick: () => topic.open(task.id),
                            },
                        ]),
                  ...(canMove
                      ? [
                            {
                                icon: IndentIncrease,
                                label: __('Move under a task…'),
                                onClick: () => setMoveOpen(true),
                            },
                        ]
                      : []),
                  ...(canEdit && task.parent_task
                      ? [
                            {
                                icon: IndentDecrease,
                                label: __('Make it a task of its own'),
                                onClick: () => void makeTopLevel(),
                            },
                        ]
                      : []),
              ]
            : [],
        breadcrumb: projectCrumbs(
            {
                href: id ? projectPath(projectSlug, `tasks`) : undefined,
                label: __('Tasks'),
            },
            ...(task?.parent_task
                ? [
                      {
                          href: parent
                              ? taskPath(projectSlug, parent.number)
                              : undefined,
                          label: parent
                              ? __('#%1$d %2$s', parent.number, parent.name)
                              : __('Task'),
                      },
                  ]
                : []),
            task
                ? {
                      // A click copies the number, to share it.
                      copy: __('#%d', task.number),
                      label: __('#%d', task.number),
                  }
                : { label: __('Task') },
        ),
        // A subtask: "in #120 Ship release 0.4" (the breadcrumb links to
        // it). Text only: the header snapshots it as JSON, which an
        // element would break.
        description: parent
            ? __('in #%1$d %2$s', parent.number, parent.name)
            : undefined,
        title: task?.name ?? __('Task'),
    });

    if (!id) {
        return null;
    }

    if (taskError) {
        return (
            <div className={cn('flex', 'flex-col', 'gap-3', 'p-4', 'w-full')}>
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__('Failed to load task.')}
                    </AlertDescription>
                </Alert>
            </div>
        );
    }

    if (!task || role === 'loading') {
        return (
            <div className={cn('flex', 'flex-col', 'gap-3', 'p-4', 'w-full')}>
                <Skeleton className={cn('h-8', 'w-2/3')} />
                <Skeleton className={cn('h-4', 'w-64')} />
                <Skeleton className={cn('h-4', 'w-48')} />
            </div>
        );
    }

    // Done: completed, or closed (done without being completed).
    const completed = !!task.completed_at;
    const closed = !!task.closed;
    const archived = !!task.archived_at;

    return (
        <div
            className={cn(
                'flex',
                'flex-1',
                'flex-col',
                'gap-6',
                'min-h-0',
                'w-full',
            )}
        >
            {topic.error && (
                <Alert variant="destructive">
                    <AlertDescription>{topic.error}</AlertDescription>
                </Alert>
            )}
            {archived && (
                <Alert data-slot="task-archived">
                    <Archive />
                    <AlertTitle>{__('This task is archived.')}</AlertTitle>
                    <AlertDescription>
                        {__('It no longer shows on the board or in the list.')}
                    </AlertDescription>
                </Alert>
            )}
            <div className={cn('flex', 'flex-wrap', 'gap-10', 'items-start')}>
                <div
                    className={cn(
                        'flex',
                        'flex-[999_1_35rem]',
                        'flex-col',
                        'gap-8',
                        'min-w-0',
                    )}
                >
                    <header className={cn('flex', 'flex-col', 'gap-2')}>
                        {editingName ? (
                            <TaskNameForm
                                className={cn(
                                    'font-heading',
                                    'font-semibold',
                                    'h-auto',
                                    'md:text-2xl',
                                    'py-1',
                                    'text-2xl',
                                )}
                                edits={edits}
                                projectId={id}
                                task={task}
                                workspaceId={workspaceId}
                                onDone={() => setEditingName(false)}
                            />
                        ) : compact ? (
                            <h1
                                className={cn(
                                    'font-heading',
                                    'font-semibold',
                                    'leading-tight',
                                    'text-2xl',
                                    'wrap-break-word',
                                )}
                            >
                                {canEdit ? (
                                    <button
                                        className={cn(
                                            '-mx-2',
                                            'cursor-text',
                                            'hover:bg-muted/60',
                                            'px-2',
                                            'py-1',
                                            'rounded-md',
                                            'text-left',
                                        )}
                                        title={__('Rename the task')}
                                        type="button"
                                        onClick={() => setEditingName(true)}
                                    >
                                        {task.name}
                                    </button>
                                ) : (
                                    task.name
                                )}
                            </h1>
                        ) : null}
                        <p
                            className={cn(
                                'flex',
                                'flex-wrap',
                                'gap-x-1.5',
                                'items-center',
                                'text-muted-foreground',
                                'text-sm',
                            )}
                            data-slot="task-meta"
                        >
                            <span className={cn('tabular-nums')}>
                                {__('#%d', task.number)}
                            </span>
                            <span aria-hidden>·</span>
                            {task.created_by ? (
                                <span
                                    className={cn(
                                        'flex',
                                        'gap-1',
                                        'items-center',
                                    )}
                                >
                                    {__('Created by')}
                                    <User
                                        api={workspacesApi}
                                        id={task.created_by}
                                        workspaceId={workspaceId}
                                    />
                                </span>
                            ) : (
                                <span>{__('Created')}</span>
                            )}
                            <span>{ago(task.created_at)}</span>
                            <ViaAppBadges
                                className={cn('ml-1')}
                                created={task.created_via_app}
                                updated={task.updated_via_app}
                            />
                        </p>
                        {todoPages.length > 0 && (
                            // The pages whose to-do is linked to it, each
                            // opened at that to-do.
                            <p
                                className={cn(
                                    'flex',
                                    'flex-wrap',
                                    'gap-x-3',
                                    'gap-y-1',
                                    'items-center',
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                                data-slot="task-todo-pages"
                            >
                                <span
                                    className={cn(
                                        'flex',
                                        'gap-1.5',
                                        'items-center',
                                    )}
                                >
                                    <FileText
                                        aria-hidden
                                        className={cn('size-4')}
                                    />
                                    {__n(
                                        'From the page',
                                        'From the pages',
                                        todoPages.length,
                                    )}
                                </span>
                                {todoPages.map((page) => (
                                    <Link
                                        className={cn(
                                            'font-medium',
                                            'hover:underline',
                                            'text-foreground',
                                        )}
                                        key={page.id}
                                        to={`${documentPath(page.id)}${todoHash(task.id)}`}
                                    >
                                        {page.name || __('Untitled')}
                                    </Link>
                                ))}
                            </p>
                        )}
                    </header>

                    <section
                        aria-labelledby="task-description"
                        className={cn('flex', 'flex-col', 'gap-2')}
                    >
                        <h2
                            className={cn(
                                'font-heading',
                                'font-semibold',
                                'text-base',
                            )}
                            id="task-description"
                        >
                            {__('Description')}
                        </h2>
                        {task.description_document ? (
                            <Document
                                canEdit={canEdit}
                                documentId={task.description_document}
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
                                // Its subtasks, read again.
                                onTaskCreated={subtaskCreated}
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
                    </section>

                    {!task.parent_task && (
                        <SubtasksSection
                            canEdit={canEdit}
                            locale={locale?.luxonCode}
                            projectId={id}
                            refreshKey={version + subtasksRound}
                            taskId={taskId}
                            workspace={workspace ?? null}
                            workspacesApi={workspacesApi}
                        />
                    )}

                    <section
                        aria-labelledby="task-comments"
                        className={cn(
                            'border-t',
                            'flex',
                            'flex-col',
                            'gap-3',
                            'pt-4',
                        )}
                    >
                        <h2
                            className={cn(
                                'font-heading',
                                'font-semibold',
                                'text-base',
                            )}
                            id="task-comments"
                        >
                            {__('Comments')}
                        </h2>
                        <TaskComments
                            canComment={canEdit}
                            canModerate={role === 'admin'}
                            change={edits.change}
                            focus={focusedThread}
                            projectId={id}
                            taskId={taskId}
                            workspaceId={workspaceId}
                            onChangeDone={() => {
                                edits.clearChange();
                                // Its history now links to the comment.
                                setHistoryRound((r) => r + 1);
                            }}
                        />
                    </section>

                    <ActivitiesSection
                        projectId={id}
                        refreshKey={version + subtasksRound + historyRound}
                        taskId={taskId}
                        workspace={workspace ?? null}
                        workspacesApi={workspacesApi}
                        onShowThread={showThread}
                    />
                </div>

                <aside
                    aria-label={__('Task properties')}
                    className={cn(
                        'flex',
                        'flex-[1_1_18rem]',
                        'flex-col',
                        'gap-4',
                        'max-w-sm',
                        'min-w-0',
                    )}
                >
                    {edits.error && (
                        <Alert variant="destructive">
                            <AlertTitle>{__('Error')}</AlertTitle>
                            <AlertDescription>{edits.error}</AlertDescription>
                        </Alert>
                    )}
                    <div className={cn('border', 'p-3', 'rounded-xl')}>
                        <TaskProperties
                            canAdmin={role === 'admin'}
                            canEdit={canEdit}
                            edits={edits}
                            parentTask={
                                task.parent_task ? parentTask : undefined
                            }
                            projectId={id}
                            statuses={statuses}
                            task={task}
                            workspaceId={workspaceId}
                        />
                    </div>
                    {canEdit && (
                        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                            <Button
                                className={cn('flex-1')}
                                disabled={edits.saving}
                                variant={completed ? 'outline' : 'default'}
                                onClick={() =>
                                    void edits.saveStatus(
                                        completed
                                            ? statusColumnOf(task)
                                            : COMPLETED_COLUMN,
                                    )
                                }
                            >
                                {completed ? <RotateCcw /> : <Check />}
                                {completed ? __('Reopen') : __('Complete')}
                            </Button>
                            {!closed && (
                                <Button
                                    className={cn('flex-1')}
                                    disabled={edits.saving}
                                    variant="outline"
                                    onClick={() =>
                                        void edits.saveStatus(CLOSED_COLUMN)
                                    }
                                >
                                    <CircleSlash />
                                    {__p('task', 'Close')}
                                </Button>
                            )}
                            <Button
                                className={cn('flex-1')}
                                disabled={edits.saving}
                                variant="outline"
                                onClick={() => edits.setArchived(!archived)}
                            >
                                {archived ? <ArchiveRestore /> : <Archive />}
                                {archived ? __('Unarchive') : __('Archive')}
                            </Button>
                        </div>
                    )}
                </aside>
            </div>
            {edits.dialog}
            <MoveUnderDialog
                leaves={leaves}
                open={moveOpen}
                search={searchParents}
                task={task}
                onMove={moveUnder}
                onOpenChange={setMoveOpen}
            />
        </div>
    );
};

interface ISubtasksSectionProps {
    canEdit: boolean;
    locale: string | null | undefined;
    projectId: string;
    refreshKey: number;
    taskId: string;
    workspace: Workspace | null;
    workspacesApi: WorkspacesApi;
}

const SubtasksSection = ({
    canEdit,
    locale,
    projectId,
    refreshKey,
    taskId,
    workspace,
    workspacesApi,
}: ISubtasksSectionProps) => {
    const { __ } = useI18N();
    const { projects: projectsApi } = useAPI();
    const [localRefresh, setLocalRefresh] = useState(0);
    const triggerRefresh = useCallback(() => setLocalRefresh((v) => v + 1), []);

    const { data, error, loading } = useAPIQuery(
        () =>
            listProjectTasks(projectsApi, workspace?.id ?? '', projectId, {
                // Sub-tasks in their manual order.
                order: ProjectsIdTasksGetOrderEnum.Position,
                parentTask: taskId,
                range: `items=0-${SUBTASKS_LIMIT - 1}`,
            }),
        [projectsApi, workspace, projectId, taskId, refreshKey, localRefresh],
        '@busypeople/app/pages/workspace/projects/tasks/details:subtasks',
    );

    const [creating, setCreating] = useState(false);

    return (
        <section
            aria-labelledby="task-subtasks"
            className={cn('flex', 'flex-col', 'gap-3')}
        >
            <div
                className={cn(
                    'flex',
                    'gap-2',
                    'items-center',
                    'justify-between',
                )}
            >
                <h2
                    className={cn('font-heading', 'font-semibold', 'text-base')}
                    id="task-subtasks"
                >
                    {__('Subtasks')}
                </h2>
                {canEdit && !creating && (
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setCreating(true)}
                    >
                        <Plus className={cn('size-4')} />
                        {__('Add subtask')}
                    </Button>
                )}
            </div>
            <div className={cn('flex', 'flex-col', 'gap-3')}>
                {error && (
                    <Alert variant="destructive">
                        <AlertTitle>{__('Error')}</AlertTitle>
                        <AlertDescription>
                            {__('Failed to load subtasks.')}
                        </AlertDescription>
                    </Alert>
                )}
                {!loading && data && data.list.length === 0 && !creating && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('No subtasks yet.')}
                    </p>
                )}
                {data && data.list.length > 0 && (
                    <ul className={cn('flex', 'flex-col', 'gap-2')}>
                        {data.list.map((sub) => (
                            <li key={sub.id}>
                                <SubtaskRow
                                    locale={locale}

                                    subtask={sub}
                                    workspace={workspace}
                                    workspacesApi={workspacesApi}
                                />
                            </li>
                        ))}
                    </ul>
                )}
                {canEdit && creating && (
                    <SubtaskCreateForm
                        parentTaskId={taskId}
                        projectId={projectId}
                        onCancel={() => setCreating(false)}
                        onCreated={() => {
                            setCreating(false);
                            triggerRefresh();
                        }}
                    />
                )}
            </div>
        </section>
    );
};

interface ISubtaskRowProps {
    locale: string | null | undefined;
    subtask: ProjectsTaskOutput;
    workspace: Workspace | null;
    workspacesApi: WorkspacesApi;
}

const SubtaskRow = ({
    locale,
    subtask,
    workspace,
    workspacesApi,
}: ISubtaskRowProps) => {
    const { __ } = useI18N();
    const { slug: projectSlug } = useCurrentProject();
    return (
        <div
            className={cn(
                'border',
                'flex',
                'flex-wrap',
                'gap-3',
                'items-center',
                'p-3',
                'rounded-md',
            )}
        >
            <Link
                className={cn('font-medium', 'hover:underline', 'text-sm')}
                to={taskPath(projectSlug, subtask.number)}
            >
                <span className={cn('opacity-60', 'tabular-nums')}>
                    {__('#%d', subtask.number)}
                </span>{' '}
                {subtask.name}
            </Link>
            {!!subtask.labels?.length && (
                <LabelChips compact labels={subtask.labels} max={3} />
            )}
            <span className={cn('ml-auto', 'text-muted-foreground', 'text-xs')}>
                {subtask.assignee && workspace ? (
                    <User
                        api={workspacesApi}
                        id={subtask.assignee}
                        workspaceId={workspace.id}
                    />
                ) : (
                    __('Unassigned')
                )}
            </span>
            <span
                className={cn(
                    'text-muted-foreground',
                    'text-xs',
                    'whitespace-nowrap',
                )}
            >
                {subtask.due_date
                    ? DateTime.fromISO(subtask.due_date)
                          .setLocale(locale ?? 'en-US')
                          .toLocaleString(DateTime.DATE_MED)
                    : __('No due date')}
            </span>
        </div>
    );
};

interface ISubtaskCreateFormProps {
    onCancel: () => void;
    onCreated: () => void;
    parentTaskId: string;
    projectId: string;
}

const SubtaskCreateForm = ({
    onCancel,
    onCreated,
    parentTaskId,
    projectId,
}: ISubtaskCreateFormProps) => {
    const { __ } = useI18N();
    const nameOf = useMemberDisplayName();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();

    // Not a form value: the description editor is still uploading a file.
    const [uploading, setUploading] = useState(false);

    // Sub-tasks have no milestone nor sprint: they stay null.
    const form = useForm<TaskCreateFormValues>({
        defaultValues: taskCreateFormValues(null),
        resolver: zodResolver(taskCreateFormSchema),
    });

    const create = async (values: TaskCreateFormValues) => {
        if (!workspace) {
            form.setError('root', { message: __('No workspace selected.') });
            return;
        }
        try {
            // The description goes with it: the server creates its document.
            const created = await projectsApi.projectsIdTasksPost(
                workspace.id,
                projectId,
                {
                    ...toTaskPostInput(values, {
                        milestonesEnabled: false,
                        sprintsEnabled: false,
                    }),
                    parent_task: parentTaskId,
                },
            );
            getLogger(
                '@busypeople/app/pages/workspace/projects/tasks/details:create',
            ).debug('subtask created', {
                parentTaskId,
                projectId,
                taskId: created.data.id,
            });
            onCreated();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/tasks/details:create',
            ).debug('failed to create subtask', {
                error: describeError(err),
                parentTaskId,
                projectId,
            });
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'name',
                    message: __('A task with this name already exists.'),
                },
                fields: { due_date: 'dueDate' },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('Failed to create subtask.'),
                });
            }
        }
    };

    const saving = form.formState.isSubmitting;
    const error = form.formState.errors.root?.message;

    return (
        <Form
            className={cn(
                'border',
                'border-dashed',
                'flex',
                'flex-col',
                'gap-4',
                'p-3',
                'rounded-md',
            )}
            form={form}
            onSubmit={create}
        >
            <FormField
                control={form.control}
                label={__('Name')}
                name="name"
                required
            >
                {({ field, id: inputId, invalid, required }) => (
                    <Input
                        {...field}
                        aria-invalid={invalid}
                        className={cn('max-w-sm')}
                        id={inputId}
                        maxCharacters={256}
                        placeholder={__('Subtask name')}
                        required={required}
                    />
                )}
            </FormField>
            <FormField
                control={form.control}
                label={__('Description')}
                name="description"
            >
                {({ field }) => (
                    <RichTextEditor
                        placeholder={__('Add some details…')}
                        profile="task_description"
                        value={field.value}
                        onChange={field.onChange}
                        onUploadingChange={setUploading}
                    />
                )}
            </FormField>
            <FormDatePicker
                clearLabel={__('Clear due date')}
                control={form.control}
                controlClassName={cn('max-w-sm')}
                label={__('Due date')}
                name="dueDate"
            />
            <FormField
                control={form.control}
                label={__('Assignee')}
                name="assignee"
            >
                {({ field, id: pickerId }) =>
                    field.value ? (
                        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                            <button
                                aria-label={__(
                                    'Remove %s',
                                    nameOf(field.value),
                                )}
                                className={cn(
                                    'bg-muted',
                                    'flex',
                                    'gap-1',
                                    'hover:bg-muted/80',
                                    'items-center',
                                    'pl-2',
                                    'pr-1',
                                    'py-1',
                                    'rounded-full',
                                    'text-sm',
                                )}
                                type="button"
                                onClick={() => field.onChange(null)}
                            >
                                <span>{nameOf(field.value)}</span>
                                <X className={cn('size-3.5')} />
                            </button>
                        </div>
                    ) : (
                        // Enter in the search box picks nobody: it must
                        // not submit the form.
                        <div
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                }
                            }}
                        >
                            <WorkspaceUserPicker
                                className={cn('max-w-sm')}
                                id={pickerId}
                                kind="person"
                                project={projectId}
                                onPicked={field.onChange}
                            />
                        </div>
                    )
                }
            </FormField>

            {error && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}

            <div className={cn('flex', 'gap-2')}>
                <FormSubmit disabled={uploading} size="sm">
                    <Plus className={cn('size-4')} />
                    {saving ? __('Creating...') : __('Create subtask')}
                </FormSubmit>
                <Button
                    disabled={saving}
                    size="sm"
                    type="button"
                    variant="ghost"
                    onClick={onCancel}
                >
                    {__('Cancel')}
                </Button>
            </div>
        </Form>
    );
};

/**
 * The task's threads, read while its history is shown: the first comment
 * of each, by thread, to show under the change it goes with.
 */
function HistoryThreads({
    children,
    projectId,
    taskId,
    workspaceId,
}: {
    children: (
        threads: Map<string, TaskThread['comments'][number]>,
    ) => React.ReactNode;
    projectId: string;
    taskId: string;
    workspaceId: string;
}) {
    const { threads } = useTaskThreads({ projectId, taskId, workspaceId });
    const first = new Map<string, TaskThread['comments'][number]>();
    for (const t of threads) {
        if (t.comments[0]) first.set(t.id, t.comments[0]);
    }
    return <>{children(first)}</>;
}

interface IActivitiesSectionProps {
    /** Shows the comment thread an entry is about. */
    onShowThread: (thread: string) => void;
    projectId: string;
    refreshKey: number;
    taskId: string;
    workspace: Workspace | null;
    workspacesApi: WorkspacesApi;
}

const ActivitiesSection = ({
    onShowThread,
    projectId,
    refreshKey,
    taskId,
    workspace,
    workspacesApi,
}: IActivitiesSectionProps) => {
    const { __ } = useI18N();
    const statusesTexts = useStatusesActivityTexts();
    const ago = useRelativeTime();
    const { projects: projectsApi } = useAPI();
    // Folded at first: the task's own content comes first.
    const [open, setOpen] = useState(false);

    // The page is tied to the history it was picked for: when the task or its
    // history changes, go back to the most recent entries.
    const historyKey = `${taskId}:${refreshKey}`;
    const [pageState, setPageState] = useState({ key: historyKey, page: 0 });
    const page = pageState.key === historyKey ? pageState.page : 0;
    const setPage = (next: number) =>
        setPageState({ key: historyKey, page: Math.max(0, next) });

    // Fetch one extra item: when it comes back, an older page exists.
    const start = page * ACTIVITIES_PAGE_SIZE;
    const { data, error, loading } = useAPIQuery(
        () =>
            projectsApi.projectsIdActivitiesGet(
                workspace?.id ?? '',
                projectId,
                `items=${start}-${start + ACTIVITIES_PAGE_SIZE}`,
                // Without a subject: both its task and subtask activities.
                undefined,
                taskId,
            ),
        [projectsApi, workspace, projectId, taskId, refreshKey, start],
        '@busypeople/app/pages/workspace/projects/tasks/details:activities',
    );

    const list = data?.list ?? [];
    const items = list.slice(0, ACTIVITIES_PAGE_SIZE);
    const hasOlder = list.length > ACTIVITIES_PAGE_SIZE;

    return (
        <section
            aria-labelledby="task-history"
            className={cn('border-t', 'flex', 'flex-col', 'gap-3', 'pt-4')}
        >
            <div
                className={cn(
                    'flex',
                    'gap-2',
                    'items-center',
                    'justify-between',
                )}
            >
                <h2
                    className={cn('font-heading', 'font-semibold', 'text-base')}
                    id="task-history"
                >
                    {__('History')}
                </h2>
                <Button
                    aria-controls="task-history-list"
                    aria-expanded={open}
                    size="sm"
                    variant="ghost"
                    onClick={() => setOpen(!open)}
                >
                    {open ? __('Hide the history') : __('Show the history')}
                </Button>
            </div>
            {open && (
                <div id="task-history-list">
                    {error && (
                        <Alert variant="destructive">
                            <AlertTitle>{__('Error')}</AlertTitle>
                            <AlertDescription>
                                {__('Failed to load history.')}
                            </AlertDescription>
                        </Alert>
                    )}
                    {!loading && items.length === 0 && !error && (
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__('No history yet.')}
                        </p>
                    )}
                    {items.length > 0 && (
                        <HistoryThreads
                            projectId={projectId}
                            taskId={taskId}
                            workspaceId={workspace?.id ?? ''}
                        >
                            {(threads) => (
                                <ul
                                    className={cn(
                                        'gap-x-4',
                                        'gap-y-2',
                                        'grid',
                                        'grid-cols-[auto_auto_auto_auto]',
                                        'justify-start',
                                        'text-sm',
                                    )}
                                >
                                    {items.map((item) => {
                                        // Each by what the task was then.
                                        const label = buildTaskActivityLabel(
                                            __,
                                            item.subject === 'sub_task'
                                                ? 'sub_task'
                                                : 'task',
                                            item.action,
                                            item.details,
                                            item.parent,
                                            {
                                                milestone:
                                                    item.previous_milestone
                                                        ?.name,
                                                sprint: item.previous_sprint,
                                                status:
                                                    item.details === 'status'
                                                        ? statusesTexts.changeNames(
                                                              item.status_from,
                                                              item.status_to,
                                                          )
                                                        : null,
                                            },
                                        );
                                        if (!label) return null;
                                        return (
                                            <li
                                                className={cn(
                                                    'col-span-4',
                                                    'grid',
                                                    'grid-cols-subgrid',
                                                    'items-baseline',
                                                )}
                                                key={item.id}
                                            >
                                                <span
                                                    className={cn(
                                                        'font-medium',
                                                    )}
                                                >
                                                    {workspace ? (
                                                        <User
                                                            api={workspacesApi}
                                                            id={item.user}
                                                            workspaceId={
                                                                workspace.id
                                                            }
                                                        />
                                                    ) : null}
                                                    <ViaAppBadge
                                                        className={cn('ml-1.5')}
                                                        kind="with"
                                                        named
                                                        via={item.via_app}
                                                    />
                                                </span>
                                                <span
                                                    className={cn(
                                                        'text-muted-foreground',
                                                    )}
                                                >
                                                    {label}
                                                </span>
                                                <span
                                                    className={cn(
                                                        'text-muted-foreground',
                                                        'text-xs',
                                                        'whitespace-nowrap',
                                                    )}
                                                >
                                                    {ago(item.created_at)}
                                                </span>
                                                {item.thread ? (
                                                    <Button
                                                        className={cn(
                                                            'h-auto',
                                                            'p-0',
                                                        )}
                                                        size="sm"
                                                        variant="link"
                                                        onClick={() =>
                                                            onShowThread(
                                                                item.thread ??
                                                                    '',
                                                            )
                                                        }
                                                    >
                                                        {__('See the comment')}
                                                    </Button>
                                                ) : (
                                                    <span />
                                                )}
                                                {/* The comment that goes with it. */}
                                                {item.thread &&
                                                    threads.get(
                                                        item.thread,
                                                    ) && (
                                                        <div
                                                            className={cn(
                                                                'col-span-4',
                                                                'pl-4',
                                                            )}
                                                            data-slot="task-history-comment"
                                                        >
                                                            <ul>
                                                                <CommentItem
                                                                    canDelete={
                                                                        false
                                                                    }
                                                                    canEdit={
                                                                        false
                                                                    }
                                                                    comment={threads.get(
                                                                        item.thread,
                                                                    )!}
                                                                    onDelete={() =>
                                                                        Promise.resolve()
                                                                    }
                                                                    onEdit={() =>
                                                                        Promise.resolve()
                                                                    }
                                                                />
                                                            </ul>
                                                        </div>
                                                    )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </HistoryThreads>
                    )}
                    {(page > 0 || hasOlder) && (
                        <div className={cn('flex', 'gap-2', 'mt-4')}>
                            <Button
                                disabled={loading || page === 0}
                                size="sm"
                                variant="link"
                                onClick={() => setPage(page - 1)}
                            >
                                {__('More recent')}
                            </Button>
                            <Button
                                disabled={loading || !hasOlder}
                                size="sm"
                                variant="link"
                                onClick={() => setPage(page + 1)}
                            >
                                {__('Older')}
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
};

/**
 * Task page (`/projects/:projectSlug/tasks/:taskRef`): finds the task from
 * its number, then shows it.
 *
 * - A link with the task id (made before task numbers) is redirected to the
 *   number URL.
 * - A task of another project (a number typed in the URL) is sent through
 *   the short task URL, which finds its project.
 * - An unknown task goes back to the task list.
 */
const TaskDetailsRoute = () => {
    const { __ } = useI18N();
    const { taskRef } = useParams<{ taskRef: string }>();
    const { projectId, slug } = useCurrentProject();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const ref = useMemo(() => parseTaskRef(taskRef), [taskRef]);

    const [task, setTask] = useState<ProjectsTaskOutput | null>(null);
    const [error, setError] = useState<'failed' | 'not-found' | null>(null);

    useEffect(() => {
        if (!workspace || !ref) return;
        let cancelled = false;
        setTask(null);
        setError(null);
        const request =
            ref.kind === 'number'
                ? projectsApi.projectsTasksByNumberNumberGet(
                      workspace.id,
                      ref.number,
                  )
                : projectsApi.projectsIdTasksTaskIdGet(
                      workspace.id,
                      projectId,
                      ref.id,
                  );
        request
            .then((res) => {
                if (!cancelled) setTask(res.data);
            })
            .catch((err: unknown) => {
                if (!cancelled) {
                    getLogger(
                        '@busypeople/app/pages/workspace/projects/tasks/details:useEffect',
                    ).debug('failed to resolve task reference', {
                        error: describeError(err),
                        projectId,
                        ref,
                    });
                    setError(isNotFoundError(err) ? 'not-found' : 'failed');
                }
            });
        return () => {
            cancelled = true;
        };
    }, [projectsApi, workspace, projectId, ref, getLogger]);

    if (!ref || error === 'not-found') {
        return <Navigate replace to={projectPath(slug, 'tasks')} />;
    }
    if (error) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Failed to load task.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!task) {
        return null;
    }
    if (task.project !== projectId) {
        return <Navigate replace to={taskShortPath(task.number)} />;
    }
    if (ref.kind === 'id') {
        return <Navigate replace to={taskPath(slug, task.number)} />;
    }
    return <TaskDetails key={task.id} taskId={task.id} />;
};

export default TaskDetailsRoute;
