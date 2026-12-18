import type { Weekday } from '@busypeople/lib/time/sprints';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/** Name of a weekday, in the user's language. */
export function useWeekdayName(): (day: Weekday) => string {
    const { __ } = useI18N();
    return (day) => {
        switch (day) {
            case 'monday':
                return __('Monday');
            case 'tuesday':
                return __('Tuesday');
            case 'wednesday':
                return __('Wednesday');
            case 'thursday':
                return __('Thursday');
            case 'friday':
                return __('Friday');
            case 'saturday':
                return __('Saturday');
            case 'sunday':
                return __('Sunday');
        }
    };
}
