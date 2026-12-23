import {
    copyToWorkedDays,
    endFromField,
    endToField,
    faultyRanges,
    nextRange,
    type WorkSchedule,
} from '@busypeople/lib/work-hours/edit';
import { WEEKDAYS } from '@busypeople/lib/work-hours/schedule';
import type { WorkspacesWorkRange } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import { Switch } from '@busypeople/ui/components/switch';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CopyCheck, Plus, X } from 'lucide-react';
import { Info } from 'luxon';

interface IWorkScheduleInputProps {
    disabled?: boolean;
    /** The id of the week, for its label. */
    id?: string;
    /** Marks the ranges that can't be saved. */
    invalid?: boolean;
    onChange: (schedule: WorkSchedule) => void;
    value: WorkSchedule;
}

/**
 * The working hours of a week: each day worked or not, with its ranges of
 * hours (a break splits a day in two), copied to the other worked days with
 * a button. An end at midnight is the end of the day.
 */
function WorkScheduleInput({
    disabled = false,
    id,
    invalid = false,
    onChange,
    value,
}: IWorkScheduleInputProps) {
    const { __p, locale } = useI18N();
    const names = Info.weekdays('long', { locale: locale.luxonCode });
    const worked = WEEKDAYS.filter((day) => value[day]?.length).length;

    const setDay = (day: string, ranges: WorkspacesWorkRange[]) =>
        onChange({ ...value, [day]: ranges });

    return (
        <div
            className={cn('border', 'divide-y', 'rounded-lg')}
            data-slot="work-schedule-input"
            id={id}
        >
            {WEEKDAYS.map((day, index) => {
                const name = names[index] ?? day;
                const ranges = value[day] ?? [];
                const faulty = invalid ? faultyRanges(ranges) : null;
                const added = nextRange(ranges);
                const setRange = (
                    at: number,
                    change: Partial<WorkspacesWorkRange>,
                ) =>
                    setDay(
                        day,
                        ranges.map((r, i) =>
                            i === at ? { ...r, ...change } : r,
                        ),
                    );
                return (
                    <div
                        aria-label={name}
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-x-4',
                            'gap-y-2',
                            'items-start',
                            'px-3',
                            'py-2',
                        )}
                        key={day}
                        role="group"
                    >
                        <Label
                            className={cn(
                                'capitalize',
                                'font-normal',
                                'min-h-9',
                                'w-32',
                            )}
                        >
                            <Switch
                                checked={ranges.length > 0}
                                disabled={disabled}
                                onCheckedChange={(on) => {
                                    const first = on ? nextRange([]) : null;
                                    setDay(day, first ? [first] : []);
                                }}
                            />
                            {name}
                        </Label>
                        {ranges.length === 0 ? (
                            <span
                                className={cn(
                                    'flex',
                                    'items-center',
                                    'min-h-9',
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__p('work-hours', 'Not worked')}
                            </span>
                        ) : (
                            <ul className={cn('flex', 'flex-col', 'gap-2')}>
                                {ranges.map((range, i) => (
                                    // Ranges have no id: their place is it.
                                    <li
                                        className={cn(
                                            'flex',
                                            'gap-1.5',
                                            'items-center',
                                        )}
                                        key={i}
                                    >
                                        <Input
                                            aria-invalid={
                                                faulty?.has(i) || undefined
                                            }
                                            aria-label={__p(
                                                'work-hours',
                                                'Start',
                                            )}
                                            className={cn('w-28')}
                                            disabled={disabled}
                                            type="time"
                                            value={range.start}
                                            onChange={(e) =>
                                                setRange(i, {
                                                    start: e.target.value,
                                                })
                                            }
                                        />
                                        <span
                                            aria-hidden
                                            className={cn(
                                                'text-muted-foreground',
                                            )}
                                        >
                                            –
                                        </span>
                                        <Input
                                            aria-invalid={
                                                faulty?.has(i) || undefined
                                            }
                                            aria-label={__p(
                                                'work-hours',
                                                'End',
                                            )}
                                            className={cn('w-28')}
                                            disabled={disabled}
                                            type="time"
                                            value={endToField(range.end)}
                                            onChange={(e) =>
                                                setRange(i, {
                                                    end: endFromField(
                                                        e.target.value,
                                                    ),
                                                })
                                            }
                                        />
                                        {!disabled && ranges.length > 1 && (
                                            <Button
                                                aria-label={__p(
                                                    'work-hours',
                                                    'Remove these hours',
                                                )}
                                                size="icon-sm"
                                                type="button"
                                                variant="ghost"
                                                onClick={() =>
                                                    setDay(
                                                        day,
                                                        ranges.filter(
                                                            (_, at) => at !== i,
                                                        ),
                                                    )
                                                }
                                            >
                                                <X className={cn('size-4')} />
                                            </Button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                        {!disabled && ranges.length > 0 && (
                            <div className={cn('flex', 'gap-1', 'ml-auto')}>
                                {added && (
                                    <Button
                                        aria-label={__p(
                                            'work-hours',
                                            'Add hours',
                                        )}
                                        size="icon-sm"
                                        title={__p('work-hours', 'Add hours')}
                                        type="button"
                                        variant="ghost"
                                        onClick={() =>
                                            setDay(day, [...ranges, added])
                                        }
                                    >
                                        <Plus className={cn('size-4')} />
                                    </Button>
                                )}
                                {worked > 1 && (
                                    <Button
                                        aria-label={__p(
                                            'work-hours',
                                            'Copy to the other worked days',
                                        )}
                                        size="icon-sm"
                                        title={__p(
                                            'work-hours',
                                            'Copy to the other worked days',
                                        )}
                                        type="button"
                                        variant="ghost"
                                        onClick={() =>
                                            onChange(
                                                copyToWorkedDays(value, day),
                                            )
                                        }
                                    >
                                        <CopyCheck className={cn('size-4')} />
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

export { type IWorkScheduleInputProps, WorkScheduleInput };
