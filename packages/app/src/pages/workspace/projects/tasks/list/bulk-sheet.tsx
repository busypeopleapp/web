import * as React from 'react';

import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { useProjectSprints } from '@busypeople/app/pages/workspace/projects/sprints/context';
import { useSprintLabels } from '@busypeople/app/pages/workspace/projects/sprints/labels';
import { Button } from '@busypeople/ui/components/button';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronLeft, ChevronRight, ChevronUp, X } from 'lucide-react';

/** A field of the menu, or the menu itself. */
type Step =
    'archived' | 'assignee' | 'completed' | 'menu' | 'milestone' | 'sprint';

interface IProjectTasksListBulkSheetProps {
    bulkAssign: (userId: string) => void;
    /** Closes the selected tasks: done without being completed. */
    bulkClose: () => void;
    bulkSaving: boolean;
    bulkSetArchived: (archived: boolean) => void;
    bulkSetCompleted: (completed: boolean) => void;
    /** Sets (or removes, with null) the milestone of the selected tasks. */
    bulkSetMilestone: (milestone: null | string) => void;
    /** Sets (or removes, with null) the sprint of the selected tasks. */
    bulkSetSprint: (sprint: null | number) => void;
    clearSelection: () => void;
    projectId: string;
    selectAll: () => void;
    selectedCount: number;
    /**
     * Selected top-level tasks: only they can get a milestone or a sprint,
     * sub-tasks are skipped.
     */
    topLevelSelectedCount: number;
}

/**
 * The bulk actions on a phone: a bar at the bottom while tasks are
 * selected ("For 3 selected tasks:", clear, Actions), and Actions opens a
 * bottom sheet with the desktop panel's fields (Assignee, Archived,
 * Completed, Milestone, Sprint), each opening its choices.
 */
const ProjectTasksListBulkSheet = ({
    bulkAssign,
    bulkClose,
    bulkSaving,
    bulkSetArchived,
    bulkSetCompleted,
    bulkSetMilestone,
    bulkSetSprint,
    clearSelection,
    projectId,
    selectAll,
    selectedCount,
    topLevelSelectedCount,
}: IProjectTasksListBulkSheetProps) => {
    const { __, __n, __p } = useI18N();
    const { enabled: milestonesEnabled, milestones } = useProjectMilestones();
    const {
        currentNumber,
        enabled: sprintsEnabled,
        upcoming: upcomingSprints,
    } = useProjectSprints();
    const sprintLabels = useSprintLabels();
    const [open, setOpen] = React.useState(false);
    const [step, setStep] = React.useState<Step>('menu');

    // Nothing selected any more: the sheet goes with the bar.
    React.useEffect(() => {
        if (selectedCount === 0) setOpen(false);
    }, [selectedCount]);

    if (selectedCount === 0) return null;

    const forSelected = __n(
        'For %1$d selected task:',
        'For %1$d selected tasks:',
        selectedCount,
        selectedCount,
    );
    const skipped = topLevelSelectedCount < selectedCount;
    // Done: the sheet closes, the selection goes (as on desktop).
    const run = (action: () => void) => () => {
        action();
        setOpen(false);
    };

    const fields: { label: string; step: Step }[] = [
        { label: __('Assignee'), step: 'assignee' },
        { label: __('Archived'), step: 'archived' },
        { label: __('Completed'), step: 'completed' },
        ...(milestonesEnabled
            ? [
                  {
                      label: skipped
                          ? __('Milestone (sub-tasks skipped)')
                          : __('Milestone'),
                      step: 'milestone' as const,
                  },
              ]
            : []),
        ...(sprintsEnabled
            ? [
                  {
                      label: skipped
                          ? __('Sprint (sub-tasks skipped)')
                          : __('Sprint'),
                      step: 'sprint' as const,
                  },
              ]
            : []),
    ];
    const title = fields.find((f) => f.step === step)?.label ?? forSelected;

    const choices = (): { label: string; onPick: () => void }[] => {
        switch (step) {
            case 'archived':
                return [
                    {
                        label: __('Archive'),
                        onPick: () => bulkSetArchived(true),
                    },
                    {
                        label: __('Un-archive'),
                        onPick: () => bulkSetArchived(false),
                    },
                ];
            case 'completed':
                return [
                    {
                        label: __('Mark as completed'),
                        onPick: () => bulkSetCompleted(true),
                    },
                    { label: __p('task', 'Close'), onPick: bulkClose },
                    {
                        label: __('Reopen'),
                        onPick: () => bulkSetCompleted(false),
                    },
                ];
            case 'milestone':
                return [
                    ...milestones.map((m) => ({
                        label: m.name,
                        onPick: () => bulkSetMilestone(m.id),
                    })),
                    {
                        label: __('Remove milestone'),
                        onPick: () => bulkSetMilestone(null),
                    },
                ];
            case 'sprint':
                return [
                    ...upcomingSprints.map((s) => ({
                        label:
                            s.number === currentNumber
                                ? __(
                                      '%s (current)',
                                      sprintLabels.short(s.number),
                                  )
                                : sprintLabels.short(s.number),
                        onPick: () => bulkSetSprint(s.number),
                    })),
                    {
                        label: __('Remove sprint'),
                        onPick: () => bulkSetSprint(null),
                    },
                ];
            default:
                return [];
        }
    };

    const rowClass = cn(
        'border-b',
        'flex',
        'gap-3',
        'hover:bg-muted/50',
        'items-center',
        'min-h-12',
        'px-1',
        'text-left',
        'text-sm',
        'w-full',
    );

    return (
        <>
            <div
                aria-label={forSelected}
                className={cn(
                    'bg-background',
                    'border-t',
                    'bottom-0',
                    'fixed',
                    'flex',
                    'gap-2',
                    'inset-x-0',
                    'items-center',
                    'pb-[max(0.75rem,env(safe-area-inset-bottom))]',
                    'pt-3',
                    'px-3',
                    'shadow-[0_-8px_24px_rgba(0,0,0,0.25)]',
                    'z-40',
                )}
                data-slot="bulk-bar"
                role="region"
            >
                <Button
                    aria-label={__('Clear the selection')}
                    disabled={bulkSaving}
                    size="icon"
                    variant="ghost"
                    onClick={clearSelection}
                >
                    <X aria-hidden />
                </Button>
                <span className={cn('flex-1', 'font-medium', 'text-sm')}>
                    {forSelected}
                </span>
                <Button
                    disabled={bulkSaving}
                    onClick={() => {
                        setStep('menu');
                        setOpen(true);
                    }}
                >
                    {__('Actions')}
                    <ChevronUp aria-hidden />
                </Button>
            </div>

            <Sheet open={open} onOpenChange={setOpen}>
                <SheetContent
                    className={cn('max-h-[85vh]', 'rounded-t-xl')}
                    side="bottom"
                >
                    <SheetHeader className={cn('pb-0')}>
                        {step !== 'menu' && (
                            <button
                                className={cn(
                                    'flex',
                                    'gap-1',
                                    'items-center',
                                    'min-h-8',
                                    'text-primary',
                                    'text-sm',
                                )}
                                type="button"
                                onClick={() => setStep('menu')}
                            >
                                <ChevronLeft
                                    aria-hidden
                                    className={cn('size-4')}
                                />
                                {__('All actions')}
                            </button>
                        )}
                        <SheetTitle>{title}</SheetTitle>
                        <SheetDescription
                            className={cn(step === 'menu' && 'sr-only')}
                        >
                            {forSelected}
                        </SheetDescription>
                    </SheetHeader>
                    <div className={cn('overflow-y-auto', 'pb-6', 'px-4')}>
                        {step === 'menu' && (
                            <>
                                <div className={cn('flex', 'justify-end')}>
                                    <Button
                                        size="sm"
                                        variant="link"
                                        onClick={selectAll}
                                    >
                                        {__('Select all tasks')}
                                    </Button>
                                </div>
                                {fields.map((f) => (
                                    <button
                                        className={rowClass}
                                        key={f.step}
                                        type="button"
                                        onClick={() => setStep(f.step)}
                                    >
                                        <span className={cn('flex-1')}>
                                            {f.label}
                                        </span>
                                        <span
                                            className={cn(
                                                'text-muted-foreground',
                                            )}
                                        >
                                            {f.step === 'assignee'
                                                ? __('Pick a member...')
                                                : __('Pick an action...')}
                                        </span>
                                        <ChevronRight
                                            aria-hidden
                                            className={cn(
                                                'size-4',
                                                'text-muted-foreground',
                                            )}
                                        />
                                    </button>
                                ))}
                            </>
                        )}
                        {step === 'assignee' && (
                            <WorkspaceUserPicker
                                className={cn('w-full')}
                                disabled={bulkSaving}
                                placeholder={__('Pick a member...')}
                                project={projectId}
                                onPicked={(m) =>
                                    run(() => bulkAssign(m.user_id))()
                                }
                            />
                        )}
                        {step !== 'menu' &&
                            step !== 'assignee' &&
                            choices().map((c) => (
                                <button
                                    className={cn(
                                        rowClass,
                                        'disabled:opacity-50',
                                    )}
                                    disabled={
                                        bulkSaving ||
                                        // Sub-tasks get no milestone nor
                                        // sprint.
                                        ((step === 'milestone' ||
                                            step === 'sprint') &&
                                            topLevelSelectedCount === 0)
                                    }
                                    key={c.label}
                                    type="button"
                                    onClick={run(c.onPick)}
                                >
                                    {c.label}
                                </button>
                            ))}
                    </div>
                </SheetContent>
            </Sheet>
        </>
    );
};

export default ProjectTasksListBulkSheet;
