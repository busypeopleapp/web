import {
    type IPaletteAction,
    usePaletteActions,
} from '@busypeople/app/layouts/palette/context';
import { useRecordRecent } from '@busypeople/app/layouts/palette/use-recent';
import {
    CLOSED_COLUMN,
    COMPLETED_COLUMN,
    type Status,
    statusColumnOf,
    TODO_COLUMN,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import {
    boardColumnOf,
    statusChoices,
} from '@busypeople/app/pages/workspace/projects/kanban/task-panel-rules';
import {
    taskPath,
    taskShortPath,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import type { TaskEdits } from '@busypeople/app/pages/workspace/projects/tasks/use-task-edits';
import usePlatform from '@busypeople/app/platform/use';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import type { ProjectsTaskOutput } from '@busypeople/server/client/api';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import {
    Archive,
    ArchiveRestore,
    CalendarClock,
    Check,
    CircleDot,
    CircleSlash,
    Link,
    MessageSquarePlus,
    RotateCcw,
    Tag,
    UserCheck,
} from 'lucide-react';
import { DateTime } from 'luxon';
import { toast } from 'sonner';

interface IUseTaskPaletteOptions {
    canEdit: boolean;
    edits: TaskEdits;
    labels: ILabelCategoryValues[];
    project: null | { name: string; slug: string };
    statuses: Status[];
    task: null | ProjectsTaskOutput | undefined;
}

/** Brings the composer of a new comment into view, its cursor in it. */
function focusNewComment() {
    const section = document.querySelector('[data-slot="task-comments"]');
    section?.scrollIntoView({ block: 'center' });
    const fields = section?.querySelectorAll<HTMLElement>(
        '[contenteditable="true"], textarea',
    );
    // The last one: the new comment's (the replies' come before).
    fields?.[fields.length - 1]?.focus();
}

/**
 * The task page in the palette: the task as a recent place, and its
 * actions (`>`): its status, assigning it to oneself, its due date, a
 * label, completing or reopening, archiving, commenting, its link.
 */
export function useTaskPalette({
    canEdit,
    edits,
    labels,
    project,
    statuses,
    task,
}: IUseTaskPaletteOptions): void {
    const { __, __p } = useI18N();
    const { user } = useAuth();
    const { pageURL } = usePlatform();

    useRecordRecent(
        task && project
            ? {
                  href: taskPath(project.slug, task.number),
                  id: task.id,
                  kind: 'task',
                  label: task.name,
                  meta: __('#%d', task.number),
              }
            : null,
    );

    let actions: IPaletteAction[] = [];
    if (task) {
        const completed = !!task.completed_at;
        const archived = !!task.archived_at;
        const current = boardColumnOf(task);
        const statusName = (column: string) =>
            column === TODO_COLUMN
                ? __('Todo')
                : column === COMPLETED_COLUMN
                  ? __('Completed')
                  : column === CLOSED_COLUMN
                    ? __p('task-state', 'Closed')
                    : (statuses.find((s) => s.id === column)?.name ?? column);
        const mine = task.labels?.map((l) => l.id) ?? [];
        const today = DateTime.now().startOf('day');

        const editActions: IPaletteAction[] = canEdit
            ? [
                  {
                      children: () =>
                          statusChoices(task, statuses).map((column) => ({
                              icon: CircleDot,
                              id: column,
                              label: statusName(column),
                              meta:
                                  column === current
                                      ? __('Current')
                                      : undefined,
                              run: () => void edits.saveStatus(column),
                          })),
                      icon: CircleDot,
                      id: 'status',
                      label: __('Change the status…'),
                      meta: statusName(current),
                  },
                  ...(user && task.assignee !== user.id
                      ? [
                            {
                                icon: UserCheck,
                                id: 'assign-me',
                                label: __('Assign to me'),
                                run: () => void edits.saveAssignee(user.id),
                            },
                        ]
                      : []),
                  {
                      children: () => [
                          {
                              icon: CalendarClock,
                              id: 'today',
                              label: __('Today'),
                              run: () => void edits.saveDueDate(today),
                          },
                          {
                              icon: CalendarClock,
                              id: 'tomorrow',
                              label: __('Tomorrow'),
                              run: () =>
                                  void edits.saveDueDate(
                                      today.plus({ days: 1 }),
                                  ),
                          },
                          {
                              icon: CalendarClock,
                              id: 'week',
                              label: __('In a week'),
                              run: () =>
                                  void edits.saveDueDate(
                                      today.plus({ weeks: 1 }),
                                  ),
                          },
                          ...(task.due_date
                              ? [
                                    {
                                        icon: CalendarClock,
                                        id: 'none',
                                        label: __('No due date'),
                                        run: () =>
                                            void edits.saveDueDate(undefined),
                                    },
                                ]
                              : []),
                      ],
                      icon: CalendarClock,
                      id: 'due',
                      label: __('Set the due date…'),
                  },
                  ...(labels.some((c) => c.values.length > 0)
                      ? [
                            {
                                children: () =>
                                    labels.flatMap((category) =>
                                        category.values
                                            .filter((v) => !mine.includes(v.id))
                                            .map((value) => ({
                                                icon: Tag,
                                                id: value.id,
                                                keywords: [category.name],
                                                label: value.name,
                                                meta: category.name,
                                                // A category of one value:
                                                // it takes the other's place.
                                                run: () =>
                                                    void edits.changeLabels([
                                                        ...(category.multiple
                                                            ? mine
                                                            : mine.filter(
                                                                  (id) =>
                                                                      !category.values.some(
                                                                          (v) =>
                                                                              v.id ===
                                                                              id,
                                                                      ),
                                                              )),
                                                        value.id,
                                                    ]),
                                            })),
                                    ),
                                icon: Tag,
                                id: 'label',
                                label: __('Add a label…'),
                            },
                        ]
                      : []),
                  {
                      icon: completed ? RotateCcw : Check,
                      id: 'complete',
                      label: completed ? __('Reopen') : __('Complete'),
                      run: () =>
                          void edits.saveStatus(
                              completed
                                  ? statusColumnOf(task)
                                  : COMPLETED_COLUMN,
                          ),
                  },
                  // Closing: done without being completed; a closed task
                  // is reopened by the action above.
                  ...(task.closed
                      ? []
                      : [
                            {
                                icon: CircleSlash,
                                id: 'close',
                                label: __p('task', 'Close'),
                                run: () => void edits.saveStatus(CLOSED_COLUMN),
                            },
                        ]),
                  {
                      icon: archived ? ArchiveRestore : Archive,
                      id: 'archive',
                      label: archived ? __('Unarchive') : __('Archive'),
                      run: () => edits.setArchived(!archived),
                  },
                  {
                      icon: MessageSquarePlus,
                      id: 'comment',
                      label: __('Comment'),
                      run: () =>
                          // Once the palette is gone (it gives the focus
                          // back as it closes).
                          window.setTimeout(focusNewComment, 0),
                  },
              ]
            : [];
        actions = [
            ...editActions,
            {
                icon: Link,
                id: 'copy-link',
                label: __('Copy the link'),
                run: () => {
                    void navigator.clipboard
                        .writeText(pageURL(taskShortPath(task.number)))
                        .then(() => toast.success(__('Link copied.')));
                },
            },
        ];
    }

    usePaletteActions(
        task
            ? {
                  actions,
                  context: __('#%1$d %2$s', task.number, task.name),
              }
            : null,
    );
}
