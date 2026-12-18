import React, { useState } from 'react';

import type {
    ColumnKey,
    ColumnVisibility,
    DueFilter,
    Member,
    SortKey,
    Status,
} from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import { DateTime } from '@busypeople/lib/time/types';
import { ProjectsIdTasksGetOrderEnum } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { Calendar } from '@busypeople/ui/components/calendar';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import {
    RadioGroup,
    RadioGroupItem,
} from '@busypeople/ui/components/radio-group';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import { cn } from '@busypeople/ui/lib/utils';

import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Columns3Cog,
    Filter,
    GripVertical,
    X,
} from 'lucide-react';

const DRAG_TYPE = 'application/x-task-column';

interface IProjectTasksListTableHeaderProps {
    allVisibleSelected: boolean;
    assignedFilter: boolean | undefined;
    assigneeFilters: Member[];
    canShowDoneColumn: boolean;
    columnOrder: ColumnKey[];
    columnVisibility: ColumnVisibility;
    dueFilter: DueFilter;
    nameFilter: string;
    order: SortKey;
    orderDesc: boolean;
    projectId: string;
    setAssignedFilter: (next: boolean | undefined) => void;
    setAssigneeFilters: (next: Member[]) => void;
    setColumnOrder: (next: ColumnKey[]) => void;
    setColumnVisibility: (next: ColumnVisibility) => void;
    setDueFilter: (next: DueFilter) => void;
    setNameFilter: (next: string) => void;
    setSort: (key: SortKey) => void;
    setStatusFilters: (next: string[]) => void;
    setWithStatusFilter: (next: boolean | undefined) => void;
    statuses: Status[];
    statusFilters: string[];
    toggleSelectAll: (checked: boolean) => void;
    visibility: ColumnVisibility;
    withStatusFilter: boolean | undefined;
}

const ProjectTasksListTableHeader = ({
    allVisibleSelected,
    assignedFilter,
    assigneeFilters,
    canShowDoneColumn,
    columnOrder,
    columnVisibility,
    dueFilter,
    nameFilter,
    order,
    orderDesc,
    projectId,
    setAssignedFilter,
    setAssigneeFilters,
    setColumnOrder,
    setColumnVisibility,
    setDueFilter,
    setNameFilter,
    setSort,
    setStatusFilters,
    setWithStatusFilter,
    statuses,
    statusFilters,
    toggleSelectAll,
    visibility,
    withStatusFilter,
}: IProjectTasksListTableHeaderProps) => {
    const { __ } = useI18N();

    const sortIcon = (key: SortKey): React.ReactElement => {
        if (order !== key) {
            return (
                <ArrowUpDown
                    className={cn('opacity-40', 'size-3.5')}
                    data-slot="sort-icon-idle"
                />
            );
        }
        return orderDesc ? (
            <ArrowDown className={cn('size-3.5')} data-slot="sort-icon-desc" />
        ) : (
            <ArrowUp className={cn('size-3.5')} data-slot="sort-icon-asc" />
        );
    };

    const renderColumnHeader = (key: ColumnKey): React.ReactElement | null => {
        if (!visibility[key]) {
            return null;
        }
        const thClassName = cn('font-medium', 'px-3', 'py-2', 'text-left');
        switch (key) {
            case 'subtasks':
                return (
                    <th className={thClassName} key={key}>
                        <span className={cn('text-muted-foreground')}>
                            {__('Subtasks')}
                        </span>
                    </th>
                );
            case 'assignee':
                return (
                    <th className={thClassName} key={key}>
                        <div
                            className={cn(
                                'flex',
                                'gap-1',
                                'items-center',
                                'text-muted-foreground',
                            )}
                        >
                            {__('Assignee')}
                            <AssigneeFilterPopover
                                assignedFilter={assignedFilter}
                                projectId={projectId}
                                value={assigneeFilters}
                                onAssignedFilterChange={setAssignedFilter}
                                onChange={setAssigneeFilters}
                            />
                        </div>
                    </th>
                );
            case 'status':
                return (
                    <th className={thClassName} key={key}>
                        <div
                            className={cn(
                                'flex',
                                'gap-1',
                                'items-center',
                                'text-muted-foreground',
                            )}
                        >
                            {__('Status')}
                            <StatusFilterPopover
                                statuses={statuses}
                                value={statusFilters}
                                withStatusFilter={withStatusFilter}
                                onChange={setStatusFilters}
                                onWithStatusFilterChange={setWithStatusFilter}
                            />
                        </div>
                    </th>
                );
            case 'created':
                return (
                    <th className={thClassName} key={key}>
                        <button
                            className={cn(
                                'flex',
                                'gap-1',
                                'hover:text-foreground',
                                'items-center',
                                'text-muted-foreground',
                            )}
                            type="button"
                            onClick={() =>
                                setSort(ProjectsIdTasksGetOrderEnum.Created)
                            }
                        >
                            {__('Created')}
                            {sortIcon(ProjectsIdTasksGetOrderEnum.Created)}
                        </button>
                    </th>
                );
            case 'due':
                return (
                    <th className={thClassName} key={key}>
                        <div
                            className={cn(
                                'flex',
                                'gap-1',
                                'items-center',
                                'text-muted-foreground',
                            )}
                        >
                            <button
                                className={cn(
                                    'flex',
                                    'gap-1',
                                    'hover:text-foreground',
                                    'items-center',
                                )}
                                type="button"
                                onClick={() =>
                                    setSort(ProjectsIdTasksGetOrderEnum.DueDate)
                                }
                            >
                                {__('Due')}
                                {sortIcon(ProjectsIdTasksGetOrderEnum.DueDate)}
                            </button>
                            <DueFilterPopover
                                value={dueFilter}
                                onChange={setDueFilter}
                            />
                        </div>
                    </th>
                );
            case 'done':
                return (
                    <th className={thClassName} key={key}>
                        <span className={cn('text-muted-foreground')}>
                            {__('Archived/Completed')}
                        </span>
                    </th>
                );
        }
    };

    return (
        <thead className={cn('bg-muted/50', 'sticky', 'top-0', 'z-10')}>
            <tr className={cn('border-b')}>
                <th className={cn('pl-3', 'pr-1', 'py-2', 'text-left', 'w-20')}>
                    <div className={cn('flex', 'gap-2', 'items-center')}>
                        <ColumnVisibilityPopover
                            canShowDone={canShowDoneColumn}
                            columnOrder={columnOrder}
                            setColumnOrder={setColumnOrder}
                            value={columnVisibility}
                            onChange={setColumnVisibility}
                        />
                        <Checkbox
                            aria-label={__('Select all tasks')}
                            checked={allVisibleSelected}
                            onCheckedChange={(c) => toggleSelectAll(c === true)}
                        />
                    </div>
                </th>
                <th className={cn('font-medium', 'px-3', 'py-2', 'text-left')}>
                    <div className={cn('flex', 'gap-1', 'items-center')}>
                        <button
                            className={cn(
                                'flex',
                                'gap-1',
                                'hover:text-foreground',
                                'items-center',
                                'text-muted-foreground',
                            )}
                            type="button"
                            onClick={() =>
                                setSort(ProjectsIdTasksGetOrderEnum.Name)
                            }
                        >
                            {__('Name')}
                            {sortIcon(ProjectsIdTasksGetOrderEnum.Name)}
                        </button>
                        <NameFilterPopover
                            value={nameFilter}
                            onChange={setNameFilter}
                        />
                    </div>
                </th>
                {columnOrder.map((k) => renderColumnHeader(k))}
            </tr>
        </thead>
    );
};

interface IColumnVisibilityPopoverProps {
    canShowDone: boolean;
    columnOrder: ColumnKey[];
    onChange: (next: ColumnVisibility) => void;
    setColumnOrder: (next: ColumnKey[]) => void;
    value: ColumnVisibility;
}

const ColumnVisibilityPopover = ({
    canShowDone,
    columnOrder,
    onChange,
    setColumnOrder,
    value,
}: IColumnVisibilityPopoverProps) => {
    const { __ } = useI18N();
    const [open, setOpen] = useState(false);
    const [dragOverKey, setDragOverKey] = useState<ColumnKey | null>(null);

    const toggle = (key: ColumnKey, checked: boolean) => {
        onChange({ ...value, [key]: checked });
    };

    const labels: Record<ColumnKey, string> = {
        assignee: __('Assignee'),
        created: __('Created'),
        done: __('Archived/Completed'),
        due: __('Due'),
        status: __('Status'),
        subtasks: __('Subtasks'),
    };

    const visibleItems = columnOrder.filter((k) => k !== 'done' || canShowDone);

    const onDragStart = (key: ColumnKey) => (e: React.DragEvent) => {
        e.dataTransfer.setData(DRAG_TYPE, key);
        e.dataTransfer.effectAllowed = 'move';
    };
    const onDragOver = (key: ColumnKey) => (e: React.DragEvent) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) {
            return;
        }
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (dragOverKey !== key) {
            setDragOverKey(key);
        }
    };
    const onDragLeave = (key: ColumnKey) => () => {
        if (dragOverKey === key) {
            setDragOverKey(null);
        }
    };
    const onDrop = (target: ColumnKey) => (e: React.DragEvent) => {
        e.preventDefault();
        setDragOverKey(null);
        const src = e.dataTransfer.getData(DRAG_TYPE) as ColumnKey;
        if (!src || src === target) {
            return;
        }
        const rest = columnOrder.filter((k) => k !== src);
        const idx = rest.indexOf(target);
        if (idx < 0) {
            return;
        }
        rest.splice(idx, 0, src);
        setColumnOrder(rest);
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    aria-label={__('Show or hide columns')}
                    className={cn('size-6')}
                    size="icon"
                    variant="ghost"
                >
                    <Columns3Cog className={cn('size-3.5')} />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('w-64')}>
                <ul
                    className={cn('flex', 'flex-col', 'gap-0.5')}
                    onDragEnd={() => setDragOverKey(null)}
                >
                    {visibleItems.map((key) => (
                        <li
                            className={cn(
                                'flex',
                                'gap-2',
                                'items-center',
                                'px-1',
                                'py-1',
                                'rounded',

                                dragOverKey === key && 'bg-accent',
                            )}
                            draggable
                            key={key}
                            onDragLeave={onDragLeave(key)}
                            onDragOver={onDragOver(key)}
                            onDragStart={onDragStart(key)}
                            onDrop={onDrop(key)}
                        >
                            <GripVertical
                                aria-label={__('Drag to reorder column')}
                                className={cn(
                                    'cursor-grab',
                                    'size-3.5',
                                    'text-muted-foreground',
                                )}
                            />
                            <Checkbox
                                checked={value[key]}
                                id={`col-${key}`}
                                onCheckedChange={(c) => toggle(key, c === true)}
                            />
                            <Label
                                className={cn('cursor-pointer', 'flex-1')}
                                htmlFor={`col-${key}`}
                            >
                                {labels[key]}
                            </Label>
                        </li>
                    ))}
                </ul>
            </PopoverContent>
        </Popover>
    );
};

interface INameFilterPopoverProps {
    onChange: (v: string) => void;
    value: string;
}

export const NameFilterPopover = ({
    onChange,
    value,
}: INameFilterPopoverProps) => {
    const { __ } = useI18N();
    const [draft, setDraft] = useState(value);
    const [open, setOpen] = useState(false);

    React.useEffect(() => {
        if (open) {
            setDraft(value);
        }
    }, [open, value]);

    const apply = () => {
        onChange(draft.trim());
        setOpen(false);
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    aria-label={__('Filter by name')}
                    className={cn('size-6')}
                    size="icon"
                    variant={value ? 'default' : 'ghost'}
                >
                    <Filter className={cn('size-3.5')} />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('w-64')}>
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    <Input
                        autoFocus
                        placeholder={__('Search by name')}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                apply();
                            }
                        }}
                    />
                    <div className={cn('flex', 'gap-2', 'justify-end')}>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                                setDraft('');
                                onChange('');
                                setOpen(false);
                            }}
                        >
                            {__('Clear')}
                        </Button>
                        <Button size="sm" onClick={apply}>
                            {__('Apply')}
                        </Button>
                    </div>
                </div>
            </PopoverContent>
        </Popover>
    );
};

interface IAssigneeFilterPopoverProps {
    assignedFilter: boolean | undefined;
    onAssignedFilterChange: (next: boolean | undefined) => void;
    onChange: (next: Member[]) => void;
    projectId: string;
    value: Member[];
}

export const AssigneeFilterPopover = ({
    assignedFilter,
    onAssignedFilterChange,
    onChange,
    projectId,
    value,
}: IAssigneeFilterPopoverProps) => {
    const { __ } = useI18N();
    const memberDisplayName = useMemberDisplayName();
    const [open, setOpen] = useState(false);

    const add = (m: Member) => {
        if (value.some((x) => x.user_id === m.user_id)) {
            return;
        }
        onChange([...value, m]);
    };
    const remove = (userId: string) => {
        onChange(value.filter((x) => x.user_id !== userId));
    };

    const isActive = assignedFilter !== undefined || value.length > 0;

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    aria-label={__('Filter by assignee')}
                    className={cn('size-6')}
                    size="icon"
                    variant={isActive ? 'default' : 'ghost'}
                >
                    <Filter className={cn('size-3.5')} />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('w-72')}>
                <div className={cn('flex', 'flex-col', 'gap-3')}>
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        <div className={cn('flex', 'gap-2', 'items-center')}>
                            <Checkbox
                                checked={assignedFilter === true}
                                id="assignee-only-assigned"
                                onCheckedChange={(c) =>
                                    onAssignedFilterChange(
                                        c === true ? true : undefined,
                                    )
                                }
                            />
                            <Label htmlFor="assignee-only-assigned">
                                {__('Only assigned tasks')}
                            </Label>
                        </div>
                        <div className={cn('flex', 'gap-2', 'items-center')}>
                            <Checkbox
                                checked={assignedFilter === false}
                                id="assignee-only-unassigned"
                                onCheckedChange={(c) =>
                                    onAssignedFilterChange(
                                        c === true ? false : undefined,
                                    )
                                }
                            />
                            <Label htmlFor="assignee-only-unassigned">
                                {__('Only unassigned tasks')}
                            </Label>
                        </div>
                    </div>
                    {assignedFilter !== false && (
                        <>
                            <WorkspaceUserPicker
                                placeholder={__('Add assignee...')}
                                project={projectId}
                                onPicked={add}
                            />
                            {value.length > 0 && (
                                <ul
                                    className={cn('flex', 'flex-wrap', 'gap-1')}
                                >
                                    {value.map((m) => (
                                        <li key={m.user_id}>
                                            <button
                                                aria-label={__(
                                                    'Remove %s',
                                                    memberDisplayName(m),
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
                                                    'text-xs',
                                                )}
                                                type="button"
                                                onClick={() =>
                                                    remove(m.user_id)
                                                }
                                            >
                                                <span>
                                                    {memberDisplayName(m)}
                                                </span>
                                                <X className={cn('size-3')} />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </>
                    )}
                    {isActive && (
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                                onChange([]);
                                onAssignedFilterChange(undefined);
                            }}
                        >
                            {__('Clear')}
                        </Button>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
};

interface IStatusFilterPopoverProps {
    onChange: (next: string[]) => void;
    onWithStatusFilterChange: (next: boolean | undefined) => void;
    statuses: Status[];
    value: string[];
    withStatusFilter: boolean | undefined;
}

export const StatusFilterPopover = ({
    onChange,
    onWithStatusFilterChange,
    statuses,
    value,
    withStatusFilter,
}: IStatusFilterPopoverProps) => {
    const { __ } = useI18N();
    const [open, setOpen] = useState(false);

    const toggle = (id: string, checked: boolean) => {
        if (checked) {
            if (value.includes(id)) {
                return;
            }
            onChange([...value, id]);
        } else {
            onChange(value.filter((x) => x !== id));
        }
    };

    const isActive = withStatusFilter !== undefined || value.length > 0;

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    aria-label={__('Filter by status')}
                    className={cn('size-6')}
                    size="icon"
                    variant={isActive ? 'default' : 'ghost'}
                >
                    <Filter className={cn('size-3.5')} />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('w-64')}>
                <div className={cn('flex', 'flex-col', 'gap-3')}>
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        <div className={cn('flex', 'gap-2', 'items-center')}>
                            <Checkbox
                                checked={withStatusFilter === true}
                                id="status-only-with"
                                onCheckedChange={(c) =>
                                    onWithStatusFilterChange(
                                        c === true ? true : undefined,
                                    )
                                }
                            />
                            <Label htmlFor="status-only-with">
                                {__('Only tasks with a status')}
                            </Label>
                        </div>
                        <div className={cn('flex', 'gap-2', 'items-center')}>
                            <Checkbox
                                checked={withStatusFilter === false}
                                id="status-only-without"
                                onCheckedChange={(c) =>
                                    onWithStatusFilterChange(
                                        c === true ? false : undefined,
                                    )
                                }
                            />
                            <Label htmlFor="status-only-without">
                                {__('Only tasks without a status')}
                            </Label>
                        </div>
                    </div>
                    {withStatusFilter !== false &&
                        (statuses.length === 0 ? (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__('No status defined.')}
                            </p>
                        ) : (
                            <ul className={cn('flex', 'flex-col', 'gap-1.5')}>
                                {statuses.map((s) => {
                                    const checked = value.includes(s.id);
                                    return (
                                        <li
                                            className={cn(
                                                'flex',
                                                'gap-2',
                                                'items-center',
                                            )}
                                            key={s.id}
                                        >
                                            <Checkbox
                                                checked={checked}
                                                id={`status-filter-${s.id}`}
                                                onCheckedChange={(c) =>
                                                    toggle(s.id, c === true)
                                                }
                                            />
                                            <Label
                                                className={cn(
                                                    'flex',
                                                    'gap-1.5',
                                                    'items-center',
                                                )}
                                                htmlFor={`status-filter-${s.id}`}
                                            >
                                                {s.color && (
                                                    <span
                                                        className={cn(
                                                            'inline-block',
                                                            'rounded-full',
                                                            'size-2',
                                                        )}
                                                        style={{
                                                            backgroundColor:
                                                                s.color,
                                                        }}
                                                    />
                                                )}
                                                {s.name}
                                            </Label>
                                        </li>
                                    );
                                })}
                            </ul>
                        ))}
                    {isActive && (
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                                onChange([]);
                                onWithStatusFilterChange(undefined);
                            }}
                        >
                            {__('Clear')}
                        </Button>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
};

const DUE_FILTER_OPTIONS = [
    'with',
    'without',
    'week',
    'month',
    'before',
] as const;

type DueFilterOption = (typeof DUE_FILTER_OPTIONS)[number];

interface IDueFilterPopoverProps {
    onChange: (next: DueFilter) => void;
    value: DueFilter;
}

export const DueFilterPopover = ({
    onChange,
    value,
}: IDueFilterPopoverProps) => {
    const { __ } = useI18N();
    const [open, setOpen] = useState(false);

    const labels: Record<DueFilterOption, string> = {
        before: __('Due before…'),
        month: __('Due this month'),
        week: __('Due this week'),
        with: __('With due date'),
        without: __('Without due date'),
    };

    const selectedDate =
        value.kind === 'before' && value.date
            ? DateTime.fromISO(value.date)
            : undefined;

    const isActive = value.kind !== 'none';

    const selectKind = (kind: DueFilterOption) => {
        if (kind === 'before') {
            // Default the bound to today so the filter is immediately
            // meaningful; the calendar below lets the user change it.
            onChange({
                date: (selectedDate ?? DateTime.now()).toISODate() ?? '',
                kind: 'before',
            });
            return;
        }
        onChange({ kind });
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    aria-label={__('Filter by due date')}
                    className={cn('size-6')}
                    size="icon"
                    variant={isActive ? 'default' : 'ghost'}
                >
                    <Filter className={cn('size-3.5')} />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('w-auto', 'min-w-56')}>
                <div className={cn('flex', 'flex-col', 'gap-3')}>
                    <RadioGroup
                        value={value.kind === 'none' ? '' : value.kind}
                        onValueChange={(v) => selectKind(v as DueFilterOption)}
                    >
                        {DUE_FILTER_OPTIONS.map((kind) => (
                            <div
                                className={cn('flex', 'gap-2', 'items-center')}
                                key={kind}
                            >
                                <RadioGroupItem
                                    id={`due-${kind}`}
                                    value={kind}
                                />
                                <Label htmlFor={`due-${kind}`}>
                                    {labels[kind]}
                                </Label>
                            </div>
                        ))}
                    </RadioGroup>
                    {value.kind === 'before' && (
                        <Calendar
                            mode="single"
                            selected={
                                selectedDate?.isValid
                                    ? selectedDate.toJSDate()
                                    : undefined
                            }
                            onSelect={(date) =>
                                onChange({
                                    date: date
                                        ? (DateTime.fromJSDate(
                                              date,
                                          ).toISODate() ?? '')
                                        : '',
                                    kind: 'before',
                                })
                            }
                        />
                    )}
                    {isActive && (
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onChange({ kind: 'none' })}
                        >
                            {__('Clear')}
                        </Button>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
};

export default ProjectTasksListTableHeader;
