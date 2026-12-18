import {
    type ISprintSettingsErrors,
    type ISprintSettingsValues,
    SPRINT_LENGTH_MAX,
    SPRINT_LENGTH_MIN,
} from '@busypeople/app/pages/workspace/projects/sprints/form';
import { useWeekdayName } from '@busypeople/app/pages/workspace/projects/sprints/weekday';
import {
    formatDay,
    parseDay,
    snapToWeekday,
    WEEKDAYS,
    type Weekday,
} from '@busypeople/lib/time/sprints';
import { DateTime } from '@busypeople/lib/time/types';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { DatePicker } from '@busypeople/ui/components/date-picker';
import {
    Field,
    FieldDescription,
    FieldTitle,
} from '@busypeople/ui/components/field';
import { Input } from '@busypeople/ui/components/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import { Switch } from '@busypeople/ui/components/switch';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { TriangleAlert } from 'lucide-react';

interface ISprintSettingsFieldsProps {
    disabled?: boolean;
    errors: ISprintSettingsErrors;
    onChange: (values: ISprintSettingsValues) => void;
    /** Saving moves the dates of sprints already started: warn about it. */
    shiftWarning?: boolean;
    /** Show the errors of fields left empty (after a save attempt). */
    showMissing?: boolean;
    values: ISprintSettingsValues;
}

/**
 * The sprint fields of a project form: the switch turning sprints on, then
 * the day sprints start on, their length and the first day of sprint 1.
 * Only days on the start day can be picked as the first day, and changing
 * the start day moves the first day to the next matching day.
 */
export const SprintSettingsFields = ({
    disabled,
    errors,
    onChange,
    shiftWarning,
    showMissing,
    values,
}: ISprintSettingsFieldsProps) => {
    const { __ } = useI18N();
    const weekdayName = useWeekdayName();
    // react-day-picker counts days from Sunday (0), the server from Monday.
    const allowedDay = (WEEKDAYS.indexOf(values.startDay) + 1) % 7;

    return (
        <>
            <Field>
                <FieldTitle>{__('Sprints')}</FieldTitle>
                <FieldDescription>
                    {__(
                        'Plan tasks into numbered sprints of fixed length. Turning this off hides sprints without deleting them.',
                    )}
                </FieldDescription>
                <Switch
                    checked={values.enabled}
                    disabled={disabled}
                    onCheckedChange={(enabled) =>
                        onChange({ ...values, enabled })
                    }
                />
            </Field>

            {values.enabled && (
                <>
                    <Field>
                        <FieldTitle>{__('Sprint start day')}</FieldTitle>
                        <FieldDescription>
                            {__('Day of the week every sprint starts on.')}
                        </FieldDescription>
                        <Select
                            disabled={disabled}
                            value={values.startDay}
                            onValueChange={(v) => {
                                const startDay = v as Weekday;
                                onChange({
                                    ...values,
                                    beginDate: values.beginDate
                                        ? formatDay(
                                              snapToWeekday(
                                                  parseDay(values.beginDate),
                                                  startDay,
                                              ),
                                          )
                                        : '',
                                    startDay,
                                });
                            }}
                        >
                            <SelectTrigger className={cn('max-w-sm', 'w-full')}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {WEEKDAYS.map((day) => (
                                    <SelectItem key={day} value={day}>
                                        {weekdayName(day)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Field>

                    <Field>
                        <FieldTitle>{__('Sprint length')}</FieldTitle>
                        <FieldDescription>
                            {__(
                                'Number of days in a sprint, from %d to %d.',
                                SPRINT_LENGTH_MIN,
                                SPRINT_LENGTH_MAX,
                            )}
                        </FieldDescription>
                        <Input
                            aria-invalid={!!errors.lengthDays}
                            className={cn('max-w-32')}
                            disabled={disabled}
                            max={SPRINT_LENGTH_MAX}
                            min={SPRINT_LENGTH_MIN}
                            type="number"
                            value={values.lengthDays}
                            onChange={(e) =>
                                onChange({
                                    ...values,
                                    lengthDays: e.target.value,
                                })
                            }
                        />
                        {errors.lengthDays && (
                            <p className={cn('text-destructive', 'text-sm')}>
                                {__(
                                    'Enter a number of days from %d to %d.',
                                    SPRINT_LENGTH_MIN,
                                    SPRINT_LENGTH_MAX,
                                )}
                            </p>
                        )}
                    </Field>

                    <Field>
                        <FieldTitle>{__('First sprint')}</FieldTitle>
                        <FieldDescription>
                            {__(
                                'Start date of sprint 1, on a %s.',
                                weekdayName(values.startDay),
                            )}
                        </FieldDescription>
                        <div className={cn('max-w-sm')}>
                            <DatePicker
                                disabled={disabled}
                                disabledDays={{
                                    dayOfWeek: [0, 1, 2, 3, 4, 5, 6].filter(
                                        (d) => d !== allowedDay,
                                    ),
                                }}
                                value={
                                    values.beginDate
                                        ? parseDay(values.beginDate)
                                        : undefined
                                }
                                onChange={(date?: DateTime) =>
                                    onChange({
                                        ...values,
                                        beginDate: date
                                            ? formatDay(
                                                  snapToWeekday(
                                                      date,
                                                      values.startDay,
                                                  ),
                                              )
                                            : '',
                                    })
                                }
                            />
                        </div>
                        {errors.beginDate === 'weekday' && (
                            <p className={cn('text-destructive', 'text-sm')}>
                                {__(
                                    'The first sprint must start on a %s.',
                                    weekdayName(values.startDay),
                                )}
                            </p>
                        )}
                        {errors.beginDate === 'missing' && showMissing && (
                            <p className={cn('text-destructive', 'text-sm')}>
                                {__('Pick the start date of the first sprint.')}
                            </p>
                        )}
                    </Field>

                    {shiftWarning && (
                        <Alert className={cn('max-w-xl')} variant="warning">
                            <TriangleAlert />
                            <AlertTitle>
                                {__('Sprint dates will change')}
                            </AlertTitle>
                            <AlertDescription>
                                {__(
                                    'Changing the length or the first sprint recomputes the dates of every sprint, past ones included. Tasks stay in their sprint numbers.',
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                </>
            )}
        </>
    );
};
