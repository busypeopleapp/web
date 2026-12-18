import { useEffect, useState } from 'react';

import { useProjectSprints } from '@busypeople/app/pages/workspace/projects/sprints/context';
import { useSprintLabels } from '@busypeople/app/pages/workspace/projects/sprints/labels';
import {
    CURRENT_SPRINT,
    firstPlannableDay,
    type ISprintFilter,
    sprintFilterMode,
    sprintFilterOf,
    type SprintFilterMode,
    sprintForDay,
    sprintInfo,
} from '@busypeople/app/pages/workspace/projects/sprints/rules';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { DatePicker } from '@busypeople/ui/components/date-picker';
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectSeparator,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CalendarDays, Filter, List } from 'lucide-react';

/** Select values that are not sprint numbers. */
const NONE = '__none__';
const PICK_DATE = '__date__';

interface ISprintSelectProps {
    className?: string;
    disabled?: boolean;
    onChange: (sprint: number | null) => void;
    /** Sprint number, or null for none. */
    value: number | null;
}

/**
 * Picks a task's sprint: none, the current sprint or one of the next five,
 * or any later one by picking a day in a calendar ("Pick a date…"). Closed
 * sprints can't be picked; a task already in one keeps showing it.
 */
export const SprintSelect = ({
    className,
    disabled,
    onChange,
    value,
}: ISprintSelectProps) => {
    const { __ } = useI18N();
    const { currentNumber, settings, sprints, upcoming } = useProjectSprints();
    const labels = useSprintLabels();
    const [manual, setManual] = useState(false);

    const options = upcoming.map((s) =>
        sprintInfo(s.number, sprints, settings),
    );
    // The task's sprint is not offered (closed, or further ahead): list it
    // too so the select shows it.
    const extra =
        value !== null && !upcoming.some((s) => s.number === value)
            ? sprintInfo(value, sprints, settings)
            : null;

    if (manual && settings) {
        const first = firstPlannableDay(settings, currentNumber);
        const info =
            value !== null ? sprintInfo(value, sprints, settings) : null;
        return (
            <div className={cn('flex', 'gap-2', 'w-full', className)}>
                <div className={cn('flex-1', 'min-w-0')}>
                    <DatePicker
                        disabled={disabled}
                        disabledDays={{ before: first.toJSDate() }}
                        placeholder={
                            info ? labels.label(info) : __('Pick a date')
                        }
                        value={undefined}
                        onChange={(day) => {
                            if (!day) return;
                            const n = sprintForDay(
                                day,
                                settings,
                                currentNumber,
                            );
                            if (n !== null) {
                                onChange(n);
                                setManual(false);
                            }
                        }}
                    />
                </div>
                <Button
                    aria-label={__('Back to the sprint list')}
                    className={cn('shrink-0')}
                    size="icon"
                    title={__('Back to the sprint list')}
                    type="button"
                    variant="ghost"
                    onClick={() => setManual(false)}
                >
                    <List className={cn('size-4')} />
                </Button>
            </div>
        );
    }

    return (
        <Select
            disabled={disabled}
            value={value === null ? NONE : String(value)}
            onValueChange={(v) => {
                if (v === PICK_DATE) {
                    setManual(true);
                } else {
                    onChange(v === NONE ? null : Number(v));
                }
            }}
        >
            <SelectTrigger className={cn('w-full', className)}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value={NONE}>{__('No sprint')}</SelectItem>
                {extra && (
                    <SelectItem value={String(extra.number)}>
                        {labels.label(extra)}
                    </SelectItem>
                )}
                {options.map(
                    (info) =>
                        info && (
                            <SelectItem
                                key={info.number}
                                value={String(info.number)}
                            >
                                {info.number === currentNumber
                                    ? __('%s (current)', labels.label(info))
                                    : labels.label(info)}
                            </SelectItem>
                        ),
                )}
                {settings && (
                    <>
                        <SelectSeparator />
                        <SelectItem value={PICK_DATE}>
                            <CalendarDays />
                            {__('Pick a date…')}
                        </SelectItem>
                    </>
                )}
            </SelectContent>
        </Select>
    );
};

interface ISprintChecklistProps {
    disabled?: boolean;
    /** Prefix of the checkbox ids, unique on the page. */
    idPrefix: string;
    onChange: (next: string[]) => void;
    /** Sprint numbers. */
    value: string[];
}

/**
 * Checkboxes picking sprints by number: upcoming ones first, then past
 * ones. A picked sprint not in the list (further ahead) stays listed.
 */
const SprintChecklist = ({
    disabled,
    idPrefix,
    onChange,
    value,
}: ISprintChecklistProps) => {
    const { __ } = useI18N();
    const { currentNumber, settings, sprints } = useProjectSprints();
    const labels = useSprintLabels();

    const listed = new Set(sprints.map((s) => s.number));
    const others = value.filter((v) => !listed.has(Number(v))).map(Number);
    const numbers = [
        ...sprints
            .filter((s) => !s.closed)
            .map((s) => s.number)
            .concat(others)
            .sort((a, b) => a - b),
        ...sprints
            .filter((s) => s.closed)
            .map((s) => s.number)
            .reverse(),
    ];

    const toggle = (v: string, checked: boolean) =>
        onChange(
            checked
                ? value.includes(v)
                    ? value
                    : [...value, v]
                : value.filter((x) => x !== v),
        );

    return (
        <ul
            className={cn(
                'flex',
                'flex-col',
                'gap-1.5',
                'max-h-56',
                'overflow-y-auto',
                'pl-6',
            )}
        >
            {numbers.map((n) => {
                const v = String(n);
                const info = sprintInfo(n, sprints, settings);
                return (
                    <li className={cn('flex', 'gap-2', 'items-center')} key={v}>
                        <Checkbox
                            checked={value.includes(v)}
                            disabled={disabled}
                            id={`${idPrefix}-${v}`}
                            onCheckedChange={(c) => toggle(v, c === true)}
                        />
                        <Label
                            className={cn(
                                n < currentNumber && 'text-muted-foreground',
                            )}
                            htmlFor={`${idPrefix}-${v}`}
                        >
                            {info
                                ? __('Sprint %d · %s', n, labels.dates(info))
                                : labels.short(n)}
                        </Label>
                    </li>
                );
            })}
        </ul>
    );
};

interface ISprintFilterPickerProps {
    disabled?: boolean;
    /** Prefix of the input ids, unique on the page. */
    idPrefix: string;
    onChange: (next: ISprintFilter) => void;
    /** Also offer "with a sprint" and "without a sprint" (task list). */
    presence?: boolean;
    value: ISprintFilter;
}

/**
 * Picks a sprint filter: every task, the current sprint (which follows
 * sprint closes), specific sprints by number (picked in a checklist), and
 * with `presence`, tasks with or without a sprint.
 */
export const SprintFilterPicker = ({
    disabled,
    idPrefix,
    onChange,
    presence,
    value,
}: ISprintFilterPickerProps) => {
    const { __ } = useI18N();
    const { currentNumber } = useProjectSprints();
    // "Specific sprints" with none checked yet filters nothing, like "All":
    // keep the picked mode so the checklist stays open.
    const [mode, setMode] = useState<SprintFilterMode>(() =>
        sprintFilterMode(value),
    );
    const valueMode = sprintFilterMode(value);
    useEffect(() => {
        setMode((m) =>
            m === 'specific' && valueMode === 'all' ? m : valueMode,
        );
    }, [valueMode]);

    const options: { label: string; mode: SprintFilterMode }[] = [
        { label: __('All tasks'), mode: 'all' },
        {
            label: __('Current sprint (now sprint %d)', currentNumber),
            mode: 'current',
        },
        { label: __('Specific sprints'), mode: 'specific' },
        ...(presence
            ? [
                  {
                      label: __('Only tasks with a sprint'),
                      mode: 'with' as const,
                  },
                  {
                      label: __('Only tasks without a sprint'),
                      mode: 'without' as const,
                  },
              ]
            : []),
    ];

    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            <RadioGroup
                disabled={disabled}
                value={mode}
                onValueChange={(v) => {
                    const next = v as SprintFilterMode;
                    setMode(next);
                    onChange(sprintFilterOf(next, value));
                }}
            >
                {options.map((o) => (
                    <div
                        className={cn('flex', 'gap-2', 'items-center')}
                        key={o.mode}
                    >
                        <RadioGroupItem
                            id={`${idPrefix}-mode-${o.mode}`}
                            value={o.mode}
                        />
                        <Label htmlFor={`${idPrefix}-mode-${o.mode}`}>
                            {o.label}
                        </Label>
                    </div>
                ))}
            </RadioGroup>
            {mode === 'specific' && (
                <SprintChecklist
                    disabled={disabled}
                    idPrefix={idPrefix}
                    value={value.sprints.filter((v) => v !== CURRENT_SPRINT)}
                    onChange={(sprints) => onChange({ sprints })}
                />
            )}
        </div>
    );
};

interface ISprintFilterPopoverProps {
    onChange: (next: string[]) => void;
    onWithSprintFilterChange: (next: boolean | undefined) => void;
    /** Sprint numbers or `current`: tasks of any of them. */
    value: string[];
    /** Only tasks with (true) or without (false) a sprint. */
    withSprintFilter: boolean | undefined;
}

/**
 * Filters the task list by sprint: tasks of some sprints (or of the current
 * one), or only tasks with or without a sprint.
 */
export const SprintFilterPopover = ({
    onChange,
    onWithSprintFilterChange,
    value,
    withSprintFilter,
}: ISprintFilterPopoverProps) => {
    const { __ } = useI18N();
    const [open, setOpen] = useState(false);
    const isActive = withSprintFilter !== undefined || value.length > 0;

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button size="sm" variant={isActive ? 'default' : 'outline'}>
                    <Filter className={cn('size-3.5')} />
                    {__('Sprints')}
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('w-72')}>
                <div className={cn('flex', 'flex-col', 'gap-3')}>
                    <SprintFilterPicker
                        idPrefix="sprint-filter"
                        presence
                        value={{
                            sprints: value,
                            withSprint: withSprintFilter,
                        }}
                        onChange={(next) => {
                            onWithSprintFilterChange(next.withSprint);
                            onChange(next.sprints);
                        }}
                    />
                    {isActive && (
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                                onChange([]);
                                onWithSprintFilterChange(undefined);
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
