import type * as React from 'react';
import { useNavigate } from 'react-router';

import {
    CLOSED_COLUMN,
    COMPLETED_COLUMN,
    type Status,
    TODO_COLUMN,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import {
    pickedColumnOf,
    statusChoices,
} from '@busypeople/app/pages/workspace/projects/kanban/task-panel-rules';
import { useProjectLabels } from '@busypeople/app/pages/workspace/projects/labels/context';
import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { MilestoneSelect } from '@busypeople/app/pages/workspace/projects/milestones/select';
import { useCreateMilestone } from '@busypeople/app/pages/workspace/projects/milestones/use-create';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { projectPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { useProjectSprints } from '@busypeople/app/pages/workspace/projects/sprints/context';
import { useSprintLabels } from '@busypeople/app/pages/workspace/projects/sprints/labels';
import { SprintSelect } from '@busypeople/app/pages/workspace/projects/sprints/select';
import { CompletingStatusIcon } from '@busypeople/app/pages/workspace/projects/status-completes';
import type { TaskEdits } from '@busypeople/app/pages/workspace/projects/tasks/use-task-edits';
import { DateTime } from '@busypeople/lib/time/types';
import type { ProjectsTaskOutput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { DatePicker } from '@busypeople/ui/components/date-picker';
import { LabelChips } from '@busypeople/ui/components/label-chip';
import { LabelFields } from '@busypeople/ui/components/label-fields';
import { LabelPicker } from '@busypeople/ui/components/label-picker';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import { User } from '@busypeople/ui/components/user';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { FolderTree, X } from 'lucide-react';

type Task = ProjectsTaskOutput;

/** One property: its name, then its value or the control changing it. */
function Property({
    children,
    label,
}: {
    children: React.ReactNode;
    label: string;
}) {
    return (
        <div
            className={cn(
                'gap-x-3',
                'gap-y-1',
                'grid',
                'grid-cols-[6rem_minmax(0,1fr)]',
                'items-start',
                'min-h-9',
            )}
            data-slot="task-property"
        >
            <span className={cn('pt-2', 'text-muted-foreground', 'text-sm')}>
                {label}
            </span>
            <div
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-2',
                    'justify-center',
                    'min-h-9',
                    'min-w-0',
                    'text-sm',
                )}
            >
                {children}
            </div>
        </div>
    );
}

interface ITaskPropertiesProps {
    /** Creates milestones and manages labels. */
    canAdmin: boolean;
    canEdit: boolean;
    edits: TaskEdits;
    /** A subtask's parent: its milestone and sprint are shown. */
    parentTask?: null | Task;
    projectId: string;
    /** Every status of the project, in workflow order. */
    statuses: Status[];
    task: Task;
    workspaceId: string;
}

/**
 * A task's properties (status, assignee, due date, milestone, sprint,
 * labels), each changed in place and saved at once: the task page's side
 * column and the board's panel. The status list follows the status graph,
 * like drag and drop.
 */
export function TaskProperties({
    canAdmin,
    canEdit,
    edits,
    parentTask,
    projectId,
    statuses,
    task,
    workspaceId,
}: ITaskPropertiesProps) {
    const { __, __p, locale } = useI18N();
    const { workspaces: workspacesApi } = useAPI();
    const navigate = useNavigate();
    const { slug: projectSlug } = useCurrentProject();
    const { enabled: milestonesEnabled, milestones } = useProjectMilestones();
    const createMilestone = useCreateMilestone();
    const { enabled: sprintsEnabled } = useProjectSprints();
    const sprintLabels = useSprintLabels();
    const { categories: labelCategories } = useProjectLabels();
    const { saving } = edits;

    const statusName = (column: string) =>
        column === TODO_COLUMN
            ? __('Todo')
            : column === COMPLETED_COLUMN
              ? __('Completed')
              : column === CLOSED_COLUMN
                ? __p('task-state', 'Closed')
                : (statuses.find((s) => s.id === column)?.name ?? column);
    const statusColor = (column: string) =>
        statuses.find((s) => s.id === column)?.color;
    // A status of the project's group, which the project uses.
    const fromGroup = (column: string) =>
        statuses.find((s) => s.id === column)?.scope === 'group';
    // A status that completes the tasks reaching it.
    const completes = (column: string) =>
        !!statuses.find((s) => s.id === column)?.completes;
    const milestoneName = (id: null | string | undefined) =>
        milestones.find((m) => m.id === id)?.name ?? __('No milestone');
    const sprintName = (sprint: null | number | undefined) =>
        sprint ? sprintLabels.short(sprint) : __('No sprint');

    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            <Property label={__('Status')}>
                <Select
                    disabled={!canEdit || saving}
                    value={pickedColumnOf(task, statuses)}
                    onValueChange={(to) => void edits.saveStatus(to)}
                >
                    <SelectTrigger
                        aria-label={__('Status')}
                        className={cn('w-full')}
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {statusChoices(task, statuses).map((c) => (
                            <SelectItem key={c} value={c}>
                                <span
                                    className={cn(
                                        'gap-2',
                                        'inline-flex',
                                        'items-center',
                                    )}
                                >
                                    {statusColor(c) && (
                                        <span
                                            className={cn(
                                                'inline-block',
                                                'rounded-full',
                                                'size-2',
                                            )}
                                            style={{
                                                backgroundColor: statusColor(c),
                                            }}
                                        />
                                    )}
                                    {statusName(c)}
                                    {fromGroup(c) && (
                                        <FolderTree
                                            aria-label={__(
                                                'A status of the group',
                                            )}
                                            className={cn(
                                                'size-3.5',
                                                'text-muted-foreground',
                                            )}
                                            data-slot="status-from-group"
                                            role="img"
                                        />
                                    )}
                                    {completes(c) && <CompletingStatusIcon />}
                                </span>
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </Property>

            <Property label={__('Assignee')}>
                <div className={cn('flex', 'gap-2', 'items-center', 'min-h-8')}>
                    {task.assignee ? (
                        <User
                            api={workspacesApi}
                            id={task.assignee}
                            workspaceId={workspaceId}
                        />
                    ) : (
                        <span className={cn('text-muted-foreground')}>
                            {__('Unassigned')}
                        </span>
                    )}
                    {canEdit && task.assignee && (
                        <Button
                            aria-label={__('Unassign')}
                            disabled={saving}
                            size="icon-xs"
                            variant="ghost"
                            onClick={() => edits.saveAssignee(null)}
                        >
                            <X />
                        </Button>
                    )}
                </div>
                {canEdit && (
                    <WorkspaceUserPicker
                        disabled={saving}
                        kind="person"
                        placeholder={__('Search project members…')}
                        project={projectId}
                        onPicked={(m) => edits.saveAssignee(m.user_id)}
                    />
                )}
            </Property>

            <Property label={__('Due date')}>
                {canEdit ? (
                    <div className={cn('flex', 'gap-2')}>
                        <DatePicker
                            className={cn('flex-1', 'min-w-0')}
                            value={
                                task.due_date
                                    ? DateTime.fromISO(task.due_date)
                                    : undefined
                            }
                            onChange={edits.saveDueDate}
                        />
                        {task.due_date && (
                            <Button
                                aria-label={__('Clear due date')}
                                className={cn('shrink-0')}
                                disabled={saving}
                                size="icon"
                                type="button"
                                variant="ghost"
                                onClick={() => edits.saveDueDate(undefined)}
                            >
                                <X className={cn('size-4')} />
                            </Button>
                        )}
                    </div>
                ) : (
                    <span>
                        {task.due_date
                            ? DateTime.fromISO(task.due_date)
                                  .setLocale(locale?.luxonCode ?? 'en-US')
                                  .toLocaleString(DateTime.DATE_MED)
                            : __('No due date.')}
                    </span>
                )}
            </Property>

            {milestonesEnabled && !task.parent_task && (
                <Property label={__('Milestone')}>
                    {canEdit ? (
                        <MilestoneSelect
                            disabled={saving}
                            milestones={milestones}
                            value={task.milestone ?? null}
                            onChange={edits.saveMilestone}
                            // Only admins create milestones.
                            onCreate={canAdmin ? createMilestone : undefined}
                        />
                    ) : (
                        <span>{milestoneName(task.milestone)}</span>
                    )}
                </Property>
            )}

            {sprintsEnabled && !task.parent_task && (
                <Property label={__('Sprint')}>
                    {canEdit ? (
                        <SprintSelect
                            disabled={saving}
                            value={task.sprint ?? null}
                            onChange={edits.saveSprint}
                        />
                    ) : (
                        <span>{sprintName(task.sprint)}</span>
                    )}
                </Property>
            )}

            {/* A subtask takes its parent's milestone and sprint (the
                server refuses its own). */}
            {!!task.parent_task &&
                parentTask !== undefined &&
                (milestonesEnabled || sprintsEnabled) && (
                    <Property
                        label={
                            milestonesEnabled && sprintsEnabled
                                ? __('Milestone and sprint')
                                : milestonesEnabled
                                  ? __('Milestone')
                                  : __('Sprint')
                        }
                    >
                        <span data-slot="task-parent-planning">
                            {[
                                milestonesEnabled &&
                                    milestoneName(parentTask?.milestone),
                                sprintsEnabled &&
                                    sprintName(parentTask?.sprint),
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                        </span>
                        <span
                            className={cn('text-muted-foreground', 'text-xs')}
                        >
                            {__(
                                'A sub-task follows its parent task: change them there.',
                            )}
                        </span>
                    </Property>
                )}

            <Property label={__p('labels', 'Labels')}>
                {canEdit && labelCategories.length > 0 ? (
                    <>
                        <LabelFields
                            canEdit
                            categories={labelCategories}
                            labels={edits.shownLabels}
                            onChange={(next) => void edits.changeLabels(next)}
                        />
                        <div>
                            <LabelPicker
                                categories={labelCategories}
                                labels={edits.shownLabels}
                                onChange={(next) =>
                                    void edits.changeLabels(next)
                                }
                                onManage={
                                    canAdmin
                                        ? () =>
                                              void navigate(
                                                  projectPath(
                                                      projectSlug,
                                                      'labels',
                                                  ),
                                              )
                                        : undefined
                                }
                            />
                        </div>
                    </>
                ) : task.labels?.length ? (
                    <LabelChips fit labels={task.labels} />
                ) : (
                    <span className={cn('text-muted-foreground')}>
                        {__('No labels')}
                    </span>
                )}
            </Property>
        </div>
    );
}
