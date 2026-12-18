import { useState } from 'react';

import type { Milestone } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { MilestoneChecklist } from '@busypeople/app/pages/workspace/projects/milestones/select';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { Label } from '@busypeople/ui/components/label';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Filter } from 'lucide-react';

interface IMilestoneFilterPopoverProps {
    milestones: Milestone[];
    onChange: (next: string[]) => void;
    onWithMilestoneFilterChange: (next: boolean | undefined) => void;
    /** Milestone ids: tasks of any of them. */
    value: string[];
    /** Only tasks with (true) or without (false) a milestone. */
    withMilestoneFilter: boolean | undefined;
}

/**
 * Filters the task list by milestone: tasks of some milestones, or only
 * tasks with or without a milestone.
 */
export const MilestoneFilterPopover = ({
    milestones,
    onChange,
    onWithMilestoneFilterChange,
    value,
    withMilestoneFilter,
}: IMilestoneFilterPopoverProps) => {
    const { __ } = useI18N();
    const [open, setOpen] = useState(false);

    const isActive = withMilestoneFilter !== undefined || value.length > 0;

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button size="sm" variant={isActive ? 'default' : 'outline'}>
                    <Filter className={cn('size-3.5')} />
                    {__('Milestones')}
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('w-72')}>
                <div className={cn('flex', 'flex-col', 'gap-3')}>
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        <div className={cn('flex', 'gap-2', 'items-center')}>
                            <Checkbox
                                checked={withMilestoneFilter === true}
                                id="milestone-only-with"
                                onCheckedChange={(c) =>
                                    onWithMilestoneFilterChange(
                                        c === true ? true : undefined,
                                    )
                                }
                            />
                            <Label htmlFor="milestone-only-with">
                                {__('Only tasks with a milestone')}
                            </Label>
                        </div>
                        <div className={cn('flex', 'gap-2', 'items-center')}>
                            <Checkbox
                                checked={withMilestoneFilter === false}
                                id="milestone-only-without"
                                onCheckedChange={(c) =>
                                    onWithMilestoneFilterChange(
                                        c === true ? false : undefined,
                                    )
                                }
                            />
                            <Label htmlFor="milestone-only-without">
                                {__('Only tasks without a milestone')}
                            </Label>
                        </div>
                    </div>
                    {withMilestoneFilter !== false && (
                        <MilestoneChecklist
                            idPrefix="milestone-filter"
                            milestones={milestones}
                            value={value}
                            onChange={onChange}
                        />
                    )}
                    {isActive && (
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                                onChange([]);
                                onWithMilestoneFilterChange(undefined);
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
