import * as React from 'react';

import type {
    ColumnKey,
    ColumnVisibility,
    DueFilter,
    Member,
    SortKey,
    Status,
} from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import {
    AssigneeFilterPopover,
    DueFilterPopover,
    NameFilterPopover,
    StatusFilterPopover,
} from '@busypeople/app/pages/workspace/projects/tasks/list/table-header';
import { ProjectsIdTasksGetOrderEnum } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { Label } from '@busypeople/ui/components/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ArrowDown, ArrowUp, SlidersHorizontal } from 'lucide-react';

interface IProjectTasksListPhoneToolbarProps {
    allVisibleSelected: boolean;
    assignedFilter: boolean | undefined;
    assigneeFilters: Member[];
    /** Completed or archived tasks are listed: their date can be shown. */
    canShowDone: boolean;
    columnOrder: ColumnKey[];
    columnVisibility: ColumnVisibility;
    dueFilter: DueFilter;
    nameFilter: string;
    order: SortKey;
    orderDesc: boolean;
    projectId: string;
    setAssignedFilter: (next: boolean | undefined) => void;
    setAssigneeFilters: (next: Member[]) => void;
    setColumnVisibility: (next: ColumnVisibility) => void;
    setDueFilter: (next: DueFilter) => void;
    setNameFilter: (next: string) => void;
    setOrder: (key: SortKey) => void;
    setOrderDesc: (desc: boolean) => void;
    setStatusFilters: (next: string[]) => void;
    setWithStatusFilter: (next: boolean | undefined) => void;
    statuses: Status[];
    statusFilters: string[];
    toggleSelectAll: (checked: boolean) => void;
    withStatusFilter: boolean | undefined;
}

/**
 * Above the task cards on a phone, in place of the table's header: select
 * all, the filters the column headers hold, the sort, and the Display
 * sheet choosing what the cards show (the table's columns, one setting for
 * both).
 */
const ProjectTasksListPhoneToolbar = ({
    allVisibleSelected,
    assignedFilter,
    assigneeFilters,
    canShowDone,
    columnOrder,
    columnVisibility,
    dueFilter,
    nameFilter,
    order,
    orderDesc,
    projectId,
    setAssignedFilter,
    setAssigneeFilters,
    setColumnVisibility,
    setDueFilter,
    setNameFilter,
    setOrder,
    setOrderDesc,
    setStatusFilters,
    setWithStatusFilter,
    statuses,
    statusFilters,
    toggleSelectAll,
    withStatusFilter,
}: IProjectTasksListPhoneToolbarProps) => {
    const { __ } = useI18N();
    const [displayOpen, setDisplayOpen] = React.useState(false);

    const columnLabels: Record<ColumnKey, string> = {
        assignee: __('Assignee'),
        created: __('Created'),
        done: __('Archived/Completed'),
        due: __('Due'),
        status: __('Status'),
        subtasks: __('Subtasks'),
    };
    const sortLabels: [SortKey, string][] = [
        [ProjectsIdTasksGetOrderEnum.Name, __('Name')],
        [ProjectsIdTasksGetOrderEnum.Created, __('Created')],
        [ProjectsIdTasksGetOrderEnum.DueDate, __('Due')],
        [ProjectsIdTasksGetOrderEnum.Assignee, __('Assignee')],
        ...(canShowDone
            ? [
                  [
                      ProjectsIdTasksGetOrderEnum.DoneAt,
                      __('Archived/Completed'),
                  ] as [SortKey, string],
              ]
            : []),
    ];
    const filterClass = cn(
        'border',
        'flex',
        'gap-1',
        'items-center',
        'pl-3',
        'pr-1',
        'py-1.5',
        'rounded-full',
        'text-muted-foreground',
        'text-xs',
    );

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            <div className={cn('flex', 'flex-wrap', 'gap-2.5', 'items-center')}>
                <span className={filterClass}>
                    {__('Name')}
                    <NameFilterPopover
                        value={nameFilter}
                        onChange={setNameFilter}
                    />
                </span>
                <span className={filterClass}>
                    {__('Assignee')}
                    <AssigneeFilterPopover
                        assignedFilter={assignedFilter}
                        projectId={projectId}
                        value={assigneeFilters}
                        onAssignedFilterChange={setAssignedFilter}
                        onChange={setAssigneeFilters}
                    />
                </span>
                <span className={filterClass}>
                    {__('Status')}
                    <StatusFilterPopover
                        statuses={statuses}
                        value={statusFilters}
                        withStatusFilter={withStatusFilter}
                        onChange={setStatusFilters}
                        onWithStatusFilterChange={setWithStatusFilter}
                    />
                </span>
                <span className={filterClass}>
                    {__('Due')}
                    <DueFilterPopover
                        value={dueFilter}
                        onChange={setDueFilter}
                    />
                </span>
            </div>
            <div className={cn('flex', 'gap-2', 'items-center')}>
                <Checkbox
                    aria-label={__('Select all tasks')}
                    checked={allVisibleSelected}
                    className={cn('ml-3', 'size-5')}
                    onCheckedChange={(c) => toggleSelectAll(c === true)}
                />
                <span className={cn('flex-1')} />
                <Select
                    value={order}
                    onValueChange={(v) => setOrder(v as SortKey)}
                >
                    <SelectTrigger
                        aria-label={__('Sort by')}
                        className={cn('w-40')}
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {sortLabels.map(([key, label]) => (
                            <SelectItem key={key} value={key}>
                                {label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Button
                    aria-label={
                        orderDesc
                            ? __('Descending order')
                            : __('Ascending order')
                    }
                    size="icon"
                    variant="outline"
                    onClick={() => setOrderDesc(!orderDesc)}
                >
                    {orderDesc ? (
                        <ArrowDown aria-hidden />
                    ) : (
                        <ArrowUp aria-hidden />
                    )}
                </Button>
                <Button
                    aria-label={__('Display')}
                    size="icon"
                    variant="outline"
                    onClick={() => setDisplayOpen(true)}
                >
                    <SlidersHorizontal aria-hidden />
                </Button>
            </div>

            <Sheet open={displayOpen} onOpenChange={setDisplayOpen}>
                <SheetContent className={cn('rounded-t-xl')} side="bottom">
                    <SheetHeader className={cn('pb-0')}>
                        <SheetTitle>{__('Display')}</SheetTitle>
                        <SheetDescription>
                            {__(
                                'What each task card shows, as the columns of the table.',
                            )}
                        </SheetDescription>
                    </SheetHeader>
                    <ul className={cn('pb-6', 'px-4')}>
                        {columnOrder
                            .filter((k) => k !== 'done' || canShowDone)
                            .map((key) => (
                                <li
                                    className={cn(
                                        'border-b',
                                        'flex',
                                        'gap-3',
                                        'items-center',
                                        'min-h-12',
                                    )}
                                    key={key}
                                >
                                    <Checkbox
                                        checked={columnVisibility[key]}
                                        className={cn('size-5')}
                                        id={`card-col-${key}`}
                                        onCheckedChange={(c) =>
                                            setColumnVisibility({
                                                ...columnVisibility,
                                                [key]: c === true,
                                            })
                                        }
                                    />
                                    <Label
                                        className={cn(
                                            'cursor-pointer',
                                            'flex',
                                            'flex-1',
                                            'items-center',
                                            'min-h-12',
                                        )}
                                        htmlFor={`card-col-${key}`}
                                    >
                                        {columnLabels[key]}
                                    </Label>
                                </li>
                            ))}
                    </ul>
                </SheetContent>
            </Sheet>
        </div>
    );
};

export default ProjectTasksListPhoneToolbar;
