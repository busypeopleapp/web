import * as React from 'react';

import { useProjectLabels } from '@busypeople/app/pages/workspace/projects/labels/context';
import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { MilestoneSelect } from '@busypeople/app/pages/workspace/projects/milestones/select';
import { useProjectSprints } from '@busypeople/app/pages/workspace/projects/sprints/context';
import { useSprintLabels } from '@busypeople/app/pages/workspace/projects/sprints/labels';
import { CURRENT_SPRINT } from '@busypeople/app/pages/workspace/projects/sprints/rules';
import { SprintFilterPopover } from '@busypeople/app/pages/workspace/projects/sprints/select';
import { MilestoneFilterPopover } from '@busypeople/app/pages/workspace/projects/tasks/list/milestone-filter';
import type {
    DoneMode,
    DueFilter,
    Member,
    Status,
} from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import { formatDate } from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import type { ILabelFilterServerError } from '@busypeople/lib/labels/server-error';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import { Label } from '@busypeople/ui/components/label';
import { LabelFilter } from '@busypeople/ui/components/label-filter';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronRight, PanelLeft, X } from 'lucide-react';

/** Bulk sprint value removing the sprint. */
const NO_SPRINT = '__none__';

interface IProjectTasksListHeaderProps {
    /** Archived tasks: hidden, shown, or alone. */
    archivedMode: DoneMode;
    assignedFilter: boolean | undefined;
    assigneeFilters: Member[];
    bulkAssign: (userId: string) => void;
    /** Closes the selected tasks: done without being completed. */
    bulkClose: () => void;
    bulkSaving: boolean;
    bulkSetArchived: (archived: boolean) => void;
    bulkSetCompleted: (completed: boolean) => void;
    /** Sets (or removes, with null) the milestone of the selected tasks. */
    bulkSetMilestone: (milestone: string | null) => void;
    /** Sets (or removes, with null) the sprint of the selected tasks. */
    bulkSetSprint: (sprint: number | null) => void;
    /** Changes the tasks: else no bulk actions (a read-only workspace…). */
    canEdit: boolean;
    clearSelection: () => void;
    /**
     * A phone: no bulk panel here, the bulk actions are in a sheet at the
     * bottom.
     */
    compact?: boolean;
    /** Completed tasks (closed ones included): hidden, shown, or alone. */
    completedMode: DoneMode;
    dueFilter: DueFilter;
    /** The label facets are shown beside the list. */
    facetsOpen: boolean;
    /** A label filter expression ('' for none). */
    labelFilter: string;
    /** The server refused the label filter. */
    labelFilterError: ILabelFilterServerError | null;
    luxonLocale?: string | null;
    milestoneFilters: string[];
    nameFilter: string;
    /**
     * A phone: the list's own filters, sort and display, at the end of the
     * folded Filters section.
     */
    phoneTools?: React.ReactNode;
    projectId: string;
    selectedCount: number;
    setArchivedMode: (next: DoneMode) => void;
    setAssignedFilter: (next: boolean | undefined) => void;
    setAssigneeFilters: (next: Member[]) => void;
    setCompletedMode: (next: DoneMode) => void;
    setDueFilter: (next: DueFilter) => void;
    setFacetsOpen: (open: boolean) => void;
    setLabelFilter: (expression: string) => void;
    setMilestoneFilters: (next: string[]) => void;
    setNameFilter: (next: string) => void;
    /** Unfolds every parent (`?subtasks=1`). */
    setShowSubTasks: (next: boolean) => void;
    setSprintFilters: (next: string[]) => void;
    setStatusFilters: (next: string[]) => void;
    setWithMilestoneFilter: (next: boolean | undefined) => void;
    setWithSprintFilter: (next: boolean | undefined) => void;
    setWithStatusFilter: (next: boolean | undefined) => void;
    setWithSubTasksFilter: (next: boolean | undefined) => void;
    showSubTasks: boolean;
    /** Sprint numbers or `current`. */
    sprintFilters: string[];
    statusById: Map<string, Status>;
    statusFilters: string[];
    /**
     * Selected top-level tasks: only they can get a milestone or a sprint,
     * sub-tasks are skipped.
     */
    topLevelSelectedCount: number;
    withMilestoneFilter: boolean | undefined;
    withSprintFilter: boolean | undefined;
    withStatusFilter: boolean | undefined;
    /** Tasks with (true) or without (false) subtasks; all when unset. */
    withSubTasksFilter: boolean | undefined;
}

const ProjectTasksListHeader = ({
    archivedMode,
    assignedFilter,
    assigneeFilters,
    bulkAssign,
    bulkClose,
    bulkSaving,
    bulkSetArchived,
    bulkSetCompleted,
    bulkSetMilestone,
    bulkSetSprint,
    canEdit,
    clearSelection,
    compact,
    completedMode,
    dueFilter,
    facetsOpen,
    labelFilter,
    labelFilterError,
    luxonLocale,
    milestoneFilters,
    nameFilter,
    phoneTools,
    projectId,
    selectedCount,
    setArchivedMode,
    setAssignedFilter,
    setAssigneeFilters,
    setCompletedMode,
    setDueFilter,
    setFacetsOpen,
    setLabelFilter,
    setMilestoneFilters,
    setNameFilter,
    setShowSubTasks,
    setSprintFilters,
    setStatusFilters,
    setWithMilestoneFilter,
    setWithSprintFilter,
    setWithStatusFilter,
    setWithSubTasksFilter,
    showSubTasks,
    sprintFilters,
    statusById,
    statusFilters,
    topLevelSelectedCount,
    withMilestoneFilter,
    withSprintFilter,
    withStatusFilter,
    withSubTasksFilter,
}: IProjectTasksListHeaderProps) => {
    const { __, __n, __p } = useI18N();
    const memberDisplayName = useMemberDisplayName();
    const {
        byId: milestoneById,
        enabled: milestonesEnabled,
        milestones,
    } = useProjectMilestones();
    const {
        currentNumber,
        enabled: sprintsEnabled,
        upcoming: upcomingSprints,
    } = useProjectSprints();
    const sprintLabels = useSprintLabels();
    const { categories: labelCategories } = useProjectLabels();
    const [filtersOpen, setFiltersOpen] = React.useState(false);

    const dueFilterLabel = (filter: DueFilter): string => {
        switch (filter.kind) {
            case 'none':
                return '';
            case 'with':
                return __('With due date');
            case 'without':
                return __('Without due date');
            case 'week':
                return __('Due this week');
            case 'month':
                return __('Due this month');
            case 'before':
                return __(
                    'Due before %s',
                    formatDate(luxonLocale, filter.date),
                );
        }
    };

    // Shown, sub-tasks, completed, archived, milestone, sprint: a row on
    // desktop, a sheet on a phone.
    const filterControls = (
        <>
            <div className={cn('flex', 'gap-2', 'items-center')}>
                <Checkbox
                    checked={showSubTasks}
                    id="show-sub-tasks"
                    onCheckedChange={(checked) =>
                        setShowSubTasks(checked === true)
                    }
                />
                <Label htmlFor="show-sub-tasks">{__('Show subtasks')}</Label>
            </div>
            <div className={cn('flex', 'gap-2', 'items-center')}>
                <Label htmlFor="filter-completed">
                    {__p('tasks-filter', 'Completed')}
                </Label>
                <Select
                    value={completedMode}
                    onValueChange={(v) => setCompletedMode(v as DoneMode)}
                >
                    <SelectTrigger className={cn('w-32')} id="filter-completed">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {[
                            ['hide', __p('tasks-filter', 'Hidden')],
                            ['show', __p('tasks-filter', 'Shown')],
                            ['only', __p('tasks-filter', 'Only them')],
                        ].map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                                {label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className={cn('flex', 'gap-2', 'items-center')}>
                <Label htmlFor="filter-archived">
                    {__p('tasks-filter', 'Archived')}
                </Label>
                <Select
                    value={archivedMode}
                    onValueChange={(v) => setArchivedMode(v as DoneMode)}
                >
                    <SelectTrigger className={cn('w-32')} id="filter-archived">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {[
                            ['hide', __p('tasks-filter', 'Hidden')],
                            ['show', __p('tasks-filter', 'Shown')],
                            ['only', __p('tasks-filter', 'Only them')],
                        ].map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                                {label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className={cn('flex', 'gap-2', 'items-center')}>
                <Label htmlFor="filter-sub-tasks">
                    {__p('tasks-filter', 'Subtasks')}
                </Label>
                <Select
                    value={
                        withSubTasksFilter === undefined
                            ? 'all'
                            : withSubTasksFilter
                              ? 'with'
                              : 'without'
                    }
                    onValueChange={(v) =>
                        setWithSubTasksFilter(
                            v === 'all' ? undefined : v === 'with',
                        )
                    }
                >
                    <SelectTrigger className={cn('w-44')} id="filter-sub-tasks">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">
                            {__p('tasks-filter', 'All tasks')}
                        </SelectItem>
                        <SelectItem value="with">
                            {__('With subtasks')}
                        </SelectItem>
                        <SelectItem value="without">
                            {__('Without subtasks')}
                        </SelectItem>
                    </SelectContent>
                </Select>
            </div>
            {milestonesEnabled && (
                <MilestoneFilterPopover
                    milestones={milestones}
                    value={milestoneFilters}
                    withMilestoneFilter={withMilestoneFilter}
                    onChange={setMilestoneFilters}
                    onWithMilestoneFilterChange={setWithMilestoneFilter}
                />
            )}
            {sprintsEnabled && (
                <SprintFilterPopover
                    value={sprintFilters}
                    withSprintFilter={withSprintFilter}
                    onChange={setSprintFilters}
                    onWithSprintFilterChange={setWithSprintFilter}
                />
            )}
        </>
    );
    const labelPanelButton = (
        <Button
            aria-label={__('Label panel')}
            aria-pressed={facetsOpen}
            className={cn('shrink-0')}
            size="icon"
            title={__('Label panel')}
            type="button"
            variant={facetsOpen ? 'secondary' : 'ghost'}
            onClick={() => setFacetsOpen(!facetsOpen)}
        >
            <PanelLeft aria-hidden />
        </Button>
    );
    const filtersSet = [
        showSubTasks,
        completedMode !== 'hide',
        archivedMode !== 'hide',
        withSubTasksFilter !== undefined,
        milestonesEnabled &&
            (milestoneFilters.length > 0 || withMilestoneFilter !== undefined),
        sprintsEnabled &&
            (sprintFilters.length > 0 || withSprintFilter !== undefined),
        !!nameFilter,
        assigneeFilters.length > 0 || assignedFilter !== undefined,
        statusFilters.length > 0 || withStatusFilter !== undefined,
        dueFilter.kind !== 'none',
        !!labelFilter,
    ].filter(Boolean).length;

    return (
        <>
            {canEdit && !compact && (
                <div
                    className={cn(
                        'bg-accent/40',
                        'border',
                        'flex',
                        'flex-wrap',
                        'gap-3',
                        'items-end',
                        'p-3',
                        'rounded-md',
                        'transition-opacity',

                        selectedCount === 0 && 'opacity-75',
                    )}
                >
                    <span className={cn('font-medium', 'pb-2', 'text-sm')}>
                        {selectedCount > 0
                            ? __n(
                                  'For %1$d selected task:',
                                  'For %1$d selected tasks:',
                                  selectedCount,
                                  selectedCount,
                              )
                            : __('For selected tasks:')}
                    </span>
                    <div className={cn('flex', 'flex-col', 'gap-1')}>
                        <Label className={cn('text-xs')}>
                            {__('Assignee')}
                        </Label>
                        <WorkspaceUserPicker
                            className={cn('w-56')}
                            disabled={bulkSaving || selectedCount === 0}
                            placeholder={__('Pick a member...')}
                            project={projectId}
                            onPicked={(m) => bulkAssign(m.user_id)}
                        />
                    </div>
                    <div className={cn('flex', 'flex-col', 'gap-1')}>
                        <Label className={cn('text-xs')}>
                            {__('Archived')}
                        </Label>
                        <Select
                            disabled={bulkSaving || selectedCount === 0}
                            value=""
                            onValueChange={(v) => {
                                if (v === 'archive') bulkSetArchived(true);
                                else if (v === 'unarchive')
                                    bulkSetArchived(false);
                            }}
                        >
                            <SelectTrigger className={cn('w-44')}>
                                <SelectValue
                                    placeholder={__('Pick an action...')}
                                />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="archive">
                                    {__('Archive')}
                                </SelectItem>
                                <SelectItem value="unarchive">
                                    {__('Un-archive')}
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className={cn('flex', 'flex-col', 'gap-1')}>
                        <Label className={cn('text-xs')}>
                            {__('Completed')}
                        </Label>
                        <Select
                            disabled={bulkSaving || selectedCount === 0}
                            value=""
                            onValueChange={(v) => {
                                if (v === 'complete') bulkSetCompleted(true);
                                else if (v === 'close') bulkClose();
                                else if (v === 'reopen')
                                    bulkSetCompleted(false);
                            }}
                        >
                            <SelectTrigger className={cn('w-48')}>
                                <SelectValue
                                    placeholder={__('Pick an action...')}
                                />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="complete">
                                    {__('Mark as completed')}
                                </SelectItem>
                                <SelectItem value="close">
                                    {__p('task', 'Close')}
                                </SelectItem>
                                <SelectItem value="reopen">
                                    {__('Reopen')}
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    {milestonesEnabled && (
                        <div className={cn('flex', 'flex-col', 'gap-1')}>
                            <Label className={cn('text-xs')}>
                                {topLevelSelectedCount < selectedCount
                                    ? __('Milestone (sub-tasks skipped)')
                                    : __('Milestone')}
                            </Label>
                            <MilestoneSelect
                                className={cn('w-48')}
                                disabled={
                                    bulkSaving || topLevelSelectedCount === 0
                                }
                                milestones={milestones}
                                noneLabel={__('Remove milestone')}
                                placeholder={__('Pick an action...')}
                                value={undefined}
                                onChange={bulkSetMilestone}
                            />
                        </div>
                    )}
                    {sprintsEnabled && (
                        <div className={cn('flex', 'flex-col', 'gap-1')}>
                            <Label className={cn('text-xs')}>
                                {topLevelSelectedCount < selectedCount
                                    ? __('Sprint (sub-tasks skipped)')
                                    : __('Sprint')}
                            </Label>
                            <Select
                                disabled={
                                    bulkSaving || topLevelSelectedCount === 0
                                }
                                value=""
                                onValueChange={(v) =>
                                    bulkSetSprint(
                                        v === NO_SPRINT ? null : Number(v),
                                    )
                                }
                            >
                                <SelectTrigger className={cn('w-48')}>
                                    <SelectValue
                                        placeholder={__('Pick an action...')}
                                    />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={NO_SPRINT}>
                                        {__('Remove sprint')}
                                    </SelectItem>
                                    {upcomingSprints.map((s) => (
                                        <SelectItem
                                            key={s.number}
                                            value={String(s.number)}
                                        >
                                            {s.number === currentNumber
                                                ? __(
                                                      '%s (current)',
                                                      sprintLabels.short(
                                                          s.number,
                                                      ),
                                                  )
                                                : sprintLabels.short(s.number)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <Button
                        className={cn('ml-auto')}
                        disabled={bulkSaving || selectedCount === 0}
                        size="sm"
                        variant="ghost"
                        onClick={clearSelection}
                    >
                        {__('Cancel')}
                    </Button>
                </div>
            )}
            {!compact && (
                <div
                    className={cn('flex', 'flex-wrap', 'gap-6', 'items-center')}
                >
                    {filterControls}
                </div>
            )}

            <div className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}>
                {assignedFilter !== undefined && (
                    <Chip
                        label={
                            assignedFilter
                                ? __('Only assigned tasks')
                                : __('Only unassigned tasks')
                        }
                        labelAria={__('Clear assignee filter')}
                        onRemove={() => setAssignedFilter(undefined)}
                    />
                )}
                {assignedFilter !== false &&
                    assigneeFilters.map((m) => (
                        <Chip
                            key={`assignee-${m.user_id}`}
                            label={`${__('Assignee:')} ${memberDisplayName(m)}`}
                            labelAria={__('Clear assignee filter')}
                            onRemove={() =>
                                setAssigneeFilters(
                                    assigneeFilters.filter(
                                        (x) => x.user_id !== m.user_id,
                                    ),
                                )
                            }
                        />
                    ))}
                {withStatusFilter !== undefined && (
                    <Chip
                        label={
                            withStatusFilter
                                ? __('Only tasks with a status')
                                : __('Only tasks without a status')
                        }
                        labelAria={__('Clear status filter')}
                        onRemove={() => setWithStatusFilter(undefined)}
                    />
                )}
                {withStatusFilter !== false &&
                    statusFilters.map((sid) => (
                        <Chip
                            key={`status-${sid}`}
                            label={`${__('Status:')} ${statusById.get(sid)?.name ?? sid}`}
                            labelAria={__('Clear status filter')}
                            onRemove={() =>
                                setStatusFilters(
                                    statusFilters.filter((x) => x !== sid),
                                )
                            }
                        />
                    ))}
                {milestonesEnabled && withMilestoneFilter !== undefined && (
                    <Chip
                        label={
                            withMilestoneFilter
                                ? __('Only tasks with a milestone')
                                : __('Only tasks without a milestone')
                        }
                        labelAria={__('Clear milestone filter')}
                        onRemove={() => setWithMilestoneFilter(undefined)}
                    />
                )}
                {milestonesEnabled &&
                    withMilestoneFilter !== false &&
                    milestoneFilters.map((mid) => (
                        <Chip
                            key={`milestone-${mid}`}
                            label={`${__('Milestone:')} ${milestoneById.get(mid)?.name ?? '…'}`}
                            labelAria={__('Clear milestone filter')}
                            onRemove={() =>
                                setMilestoneFilters(
                                    milestoneFilters.filter((x) => x !== mid),
                                )
                            }
                        />
                    ))}
                {sprintsEnabled && withSprintFilter !== undefined && (
                    <Chip
                        label={
                            withSprintFilter
                                ? __('Only tasks with a sprint')
                                : __('Only tasks without a sprint')
                        }
                        labelAria={__('Clear sprint filter')}
                        onRemove={() => setWithSprintFilter(undefined)}
                    />
                )}
                {sprintsEnabled &&
                    withSprintFilter !== false &&
                    sprintFilters.map((v) => (
                        <Chip
                            key={`sprint-${v}`}
                            label={
                                v === CURRENT_SPRINT
                                    ? __('Current sprint')
                                    : sprintLabels.short(Number(v))
                            }
                            labelAria={__('Clear sprint filter')}
                            onRemove={() =>
                                setSprintFilters(
                                    sprintFilters.filter((x) => x !== v),
                                )
                            }
                        />
                    ))}
                {dueFilter.kind !== 'none' && (
                    <Chip
                        label={dueFilterLabel(dueFilter)}
                        labelAria={__('Clear due date filter')}
                        onRemove={() => setDueFilter({ kind: 'none' })}
                    />
                )}
                {nameFilter && (
                    <Chip
                        label={`${__('Name:')} ${nameFilter}`}
                        labelAria={__('Clear name filter')}
                        onRemove={() => setNameFilter('')}
                    />
                )}
            </div>
            {!compact && (labelCategories.length > 0 || !!labelFilter) && (
                <div className={cn('flex', 'gap-2', 'items-start')}>
                    {labelPanelButton}
                    <LabelFilter
                        categories={labelCategories}
                        className={cn('flex-1', 'min-w-0')}
                        serverError={labelFilterError}
                        value={labelFilter}
                        onChange={setLabelFilter}
                    />
                </div>
            )}
            {compact && (
                <Collapsible open={filtersOpen} onOpenChange={setFiltersOpen}>
                    <CollapsibleTrigger asChild>
                        <Button
                            className={cn('-ml-2', 'self-start')}
                            type="button"
                            variant="ghost"
                        >
                            <ChevronRight
                                aria-hidden
                                className={cn(
                                    'transition-transform',

                                    filtersOpen && 'rotate-90',
                                )}
                            />
                            {filtersSet > 0
                                ? __('Filters (%d)', filtersSet)
                                : __('Filters')}
                        </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent
                        className={cn('flex', 'flex-col', 'gap-5', 'pt-3')}
                    >
                        <div
                            className={cn(
                                '[&>div]:justify-between',
                                'flex',
                                'flex-col',
                                'gap-3',
                            )}
                        >
                            {filterControls}
                        </div>
                        {(labelCategories.length > 0 || !!labelFilter) && (
                            <div className={cn('flex', 'flex-col', 'gap-2')}>
                                <div
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'items-center',
                                    )}
                                >
                                    <Label>{__('Labels')}</Label>
                                    {labelPanelButton}
                                </div>
                                <LabelFilter
                                    categories={labelCategories}
                                    className={cn('w-full')}
                                    serverError={labelFilterError}
                                    value={labelFilter}
                                    onChange={setLabelFilter}
                                />
                            </div>
                        )}
                        {phoneTools}
                    </CollapsibleContent>
                </Collapsible>
            )}
        </>
    );
};

interface IChipProps {
    label: string;
    labelAria: string;
    onRemove: () => void;
}

const Chip = ({ label, labelAria, onRemove }: IChipProps) => (
    <span
        className={cn(
            'bg-muted',
            'flex',
            'gap-1',
            'items-center',
            'pl-2',
            'pr-1',
            'py-1',
            'rounded-full',
            'text-xs',
        )}
    >
        {label}
        <button
            aria-label={labelAria}
            className={cn(
                'hover:bg-muted-foreground/20',
                'rounded-full',
                'p-0.5',
            )}
            type="button"
            onClick={onRemove}
        >
            <X className={cn('size-3')} />
        </button>
    </span>
);

export default ProjectTasksListHeader;
