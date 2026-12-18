import type { ISprintInfo } from '@busypeople/app/pages/workspace/projects/sprints/rules';
import { parseDay } from '@busypeople/lib/time/sprints';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/** Labels of sprints, in the user's language. */
export function useSprintLabels() {
    const { __, __n, locale } = useI18N();
    const day = (iso: string) =>
        parseDay(iso)
            .setLocale(locale?.luxonCode ?? 'en-US')
            .toLocaleString({ day: 'numeric', month: 'short' });
    /** "Nov 16 – Nov 22" */
    const dates = (info: ISprintInfo) =>
        __('%s – %s', day(info.startDate), day(info.endDate));
    return {
        dates,
        /** "Sprint 4 · Nov 16 – Nov 22", plus " · 7 tasks" when known. */
        label: (info: ISprintInfo) =>
            info.tasksCount === undefined
                ? __('Sprint %d · %s', info.number, dates(info))
                : __n(
                      'Sprint %d · %s · %d task',
                      'Sprint %d · %s · %d tasks',
                      info.tasksCount,
                      info.number,
                      dates(info),
                      info.tasksCount,
                  ),
        /** "Sprint 4" */
        short: (n: number) => __('Sprint %d', n),
    };
}
