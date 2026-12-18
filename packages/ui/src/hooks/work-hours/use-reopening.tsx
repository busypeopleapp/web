import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkHours from '@busypeople/ui/hooks/work-hours/use';
import { formatChange } from '@busypeople/ui/lib/work-hours';

/**
 * When working hours start again, for "until …" texts (`Monday 08:00`), or
 * null when it is working hours now or they never start.
 */
export default function useReopening(): string | null {
    const { locale } = useI18N();
    const { hours, isWorkingNow, nextChange } = useWorkHours();
    const zone = useTimeZone();
    if (isWorkingNow || !nextChange) return null;
    return formatChange(nextChange, hours.time_zone, locale.luxonCode, zone);
}
