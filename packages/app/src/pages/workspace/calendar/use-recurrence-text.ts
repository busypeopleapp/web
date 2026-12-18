import * as React from 'react';

import {
    nthWeekday,
    parseRecurrence,
    WEEKDAYS,
} from '@busypeople/lib/calendars/recurrence';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import { DateTime } from 'luxon';

/**
 * Says a repeat rule in words, for an event starting at `start`: "Weekly
 * on Monday, Wednesday", "Every 2 months on the second Tuesday, 10
 * times"… A rule made elsewhere, that the editor doesn't handle: "Custom
 * repeat".
 */
export function useRecurrenceText(): (
    rrule: string,
    start: DateTime,
) => string {
    const { __, __n, locale } = useI18N();
    const lang = locale.luxonCode;
    return React.useCallback(
        (rrule: string, start: DateTime) => {
            if (!rrule) return __('Does not repeat');
            const rule = parseRecurrence(rrule, start.zoneName ?? 'utc');
            if (!rule) return __('Custom repeat');
            const weekday = (code: string) =>
                DateTime.fromObject(
                    { weekday: (WEEKDAYS.indexOf(code as never) + 1) as 1 },
                    { locale: lang },
                ).toFormat('cccc');
            const n = rule.interval;
            let text: string;
            switch (rule.freq) {
                case 'DAILY':
                    text =
                        n > 1
                            ? __n('Every %d day', 'Every %d days', n, n)
                            : __('Daily');
                    break;
                case 'WEEKLY': {
                    const days = (
                        rule.weekdays?.length
                            ? rule.weekdays
                            : [WEEKDAYS[start.weekday - 1]]
                    ).map(weekday);
                    const list = new Intl.ListFormat(lang, {
                        type: 'conjunction',
                    }).format(days);
                    text =
                        rule.weekdays?.join(',') === 'MO,TU,WE,TH,FR' && n === 1
                            ? __('Every weekday (Monday to Friday)')
                            : n > 1
                              ? __n(
                                    'Every %d week on %s',
                                    'Every %d weeks on %s',
                                    n,
                                    n,
                                    list,
                                )
                              : __('Weekly on %s', list);
                    break;
                }
                case 'MONTHLY': {
                    const nth = nthWeekday(start);
                    const ordinal =
                        nth === -1
                            ? __('last')
                            : [
                                  __('first'),
                                  __('second'),
                                  __('third'),
                                  __('fourth'),
                              ][nth - 1];
                    const on =
                        rule.monthly === 'weekday'
                            ? __(
                                  'on the %s %s',
                                  ordinal,
                                  weekday(WEEKDAYS[start.weekday - 1]),
                              )
                            : __('on day %d', start.day);
                    text =
                        n > 1
                            ? __n(
                                  'Every %d month %s',
                                  'Every %d months %s',
                                  n,
                                  n,
                                  on,
                              )
                            : __('Monthly %s', on);
                    break;
                }
                case 'YEARLY': {
                    const date = start.setLocale(lang).toFormat('d MMMM');
                    text =
                        n > 1
                            ? __n(
                                  'Every %d year on %s',
                                  'Every %d years on %s',
                                  n,
                                  n,
                                  date,
                              )
                            : __('Yearly on %s', date);
                    break;
                }
            }
            if (rule.end.kind === 'count') {
                return __n(
                    '%s, %d time',
                    '%s, %d times',
                    rule.end.count,
                    text,
                    rule.end.count,
                );
            }
            if (rule.end.kind === 'until') {
                return __(
                    '%s, until %s',
                    text,
                    DateTime.fromISO(rule.end.date)
                        .setLocale(lang)
                        .toLocaleString(DateTime.DATE_MED),
                );
            }
            return text;
        },
        [__, __n, lang],
    );
}
