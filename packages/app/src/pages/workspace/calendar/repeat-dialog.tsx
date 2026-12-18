import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { FormDay } from '@busypeople/app/pages/workspace/calendar/form-day';
import {
    type IRepeatFormValues,
    repeatSchema,
} from '@busypeople/app/pages/workspace/calendar/schema';
import {
    buildRecurrence,
    type IRecurrence,
    parseRecurrence,
    WEEKDAYS,
    weekdayCode,
} from '@busypeople/lib/calendars/recurrence';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormField,
    FormInput,
    FormSelect,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { DateTime } from 'luxon';

interface IRepeatDialogProps {
    onApply: (rrule: string) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /** The event's start: its weekday and date shape the rule. */
    start: DateTime;
    /** The rule now, to start from. */
    value: string;
}

/** The form's values for a rule (a new one: weekly on the start's day). */
function valuesOf(rrule: string, start: DateTime): IRepeatFormValues {
    const rule = parseRecurrence(rrule, start.zoneName ?? 'utc');
    return {
        count: rule?.end.kind === 'count' ? rule.end.count : 10,
        end: rule?.end.kind ?? 'never',
        freq: rule?.freq ?? 'WEEKLY',
        interval: rule?.interval ?? 1,
        monthly: rule?.monthly ?? 'date',
        until:
            rule?.end.kind === 'until'
                ? rule.end.date
                : start.plus({ months: 3 }).toISODate()!,
        weekdays: rule?.weekdays ?? [weekdayCode(start)],
    };
}

/**
 * A custom repeat rule: every N days, weeks, months or years, on some
 * weekdays (weekly), by date or weekday (monthly), ending never, on a
 * date, or after a number of times.
 */
export function RepeatDialog({
    onApply,
    onOpenChange,
    open,
    start,
    value,
}: IRepeatDialogProps) {
    const { __, __p, locale } = useI18N();
    const lang = locale.luxonCode;
    const form = useForm<IRepeatFormValues>({
        defaultValues: valuesOf(value, start),
        resolver: zodResolver(repeatSchema),
    });
    React.useEffect(() => {
        if (open) form.reset(valuesOf(value, start));
    }, [form, open, start, value]);
    const freq = useWatch({ control: form.control, name: 'freq' });
    const end = useWatch({ control: form.control, name: 'end' });

    const onSubmit = (v: IRepeatFormValues) => {
        const rule: IRecurrence = {
            end:
                v.end === 'count'
                    ? { count: v.count ?? 1, kind: 'count' }
                    : v.end === 'until'
                      ? { date: v.until, kind: 'until' }
                      : { kind: 'never' },
            freq: v.freq,
            interval: v.interval ?? 1,
            monthly: v.monthly,
            weekdays: v.weekdays.length ? v.weekdays : [weekdayCode(start)],
        };
        onApply(buildRecurrence(rule, start));
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-md')}>
                <DialogHeader>
                    <DialogTitle>{__('Custom repeat')}</DialogTitle>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={onSubmit}
                >
                    <div className={cn('gap-3', 'grid', 'grid-cols-2')}>
                        <FormInput
                            control={form.control}
                            label={__('Every')}
                            name="interval"
                            required
                            type="number"
                        />
                        <FormSelect
                            control={form.control}
                            label={__('Period')}
                            name="freq"
                            options={[
                                { label: __('days'), value: 'DAILY' },
                                { label: __('weeks'), value: 'WEEKLY' },
                                { label: __('months'), value: 'MONTHLY' },
                                { label: __('years'), value: 'YEARLY' },
                            ]}
                        />
                    </div>
                    {freq === 'WEEKLY' && (
                        <FormField
                            control={form.control}
                            label={__p('calendar-repeat-weekdays', 'On')}
                            name="weekdays"
                        >
                            {({ field }) => (
                                <div
                                    className={cn('flex', 'flex-wrap', 'gap-1')}
                                >
                                    {WEEKDAYS.map((code, i) => {
                                        const on = field.value.includes(code);
                                        const name = DateTime.fromObject(
                                            { weekday: (i + 1) as 1 },
                                            { locale: lang },
                                        );
                                        return (
                                            <Button
                                                aria-label={name.toFormat(
                                                    'cccc',
                                                )}
                                                aria-pressed={on}
                                                className={cn('size-9')}
                                                key={code}
                                                size="icon"
                                                type="button"
                                                variant={
                                                    on ? 'default' : 'outline'
                                                }
                                                onClick={() =>
                                                    field.onChange(
                                                        on
                                                            ? field.value.filter(
                                                                  (d: string) =>
                                                                      d !==
                                                                      code,
                                                              )
                                                            : [
                                                                  ...field.value,
                                                                  code,
                                                              ],
                                                    )
                                                }
                                            >
                                                {name.toFormat('ccccc')}
                                            </Button>
                                        );
                                    })}
                                </div>
                            )}
                        </FormField>
                    )}
                    {freq === 'MONTHLY' && (
                        <FormSelect
                            control={form.control}
                            label={__p('calendar-repeat-month', 'On')}
                            name="monthly"
                            options={[
                                {
                                    label: __('day %d', start.day),
                                    value: 'date',
                                },
                                {
                                    label: __(
                                        'the same weekday (%s)',
                                        start.setLocale(lang).toFormat('cccc'),
                                    ),
                                    value: 'weekday',
                                },
                            ]}
                        />
                    )}
                    <FormSelect
                        control={form.control}
                        label={__('Ends')}
                        name="end"
                        options={[
                            { label: __('Never'), value: 'never' },
                            { label: __('On a date'), value: 'until' },
                            {
                                label: __('After a number of times'),
                                value: 'count',
                            },
                        ]}
                    />
                    {end === 'until' && (
                        <FormDay
                            control={form.control}
                            label={__('Last day')}
                            name="until"
                            required
                        />
                    )}
                    {end === 'count' && (
                        <FormInput
                            control={form.control}
                            label={__('Times')}
                            name="count"
                            required
                            type="number"
                        />
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            {__('Cancel')}
                        </Button>
                        <FormSubmit>{__('Done')}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
