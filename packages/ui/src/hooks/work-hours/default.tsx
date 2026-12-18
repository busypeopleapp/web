import { DEFAULT_WORK_HOURS } from '@busypeople/lib/work-hours/schedule';
import type { IWorkHoursValue } from '@busypeople/ui/hooks/work-hours/context';

const none = { calendar: false, calls: false, chat: false };

export default {
    applies: none,
    hours: DEFAULT_WORK_HOURS,
    isExempt: false,
    isWorkingNow: true,
    nextChange: null,
    ready: false,
    refresh: () => {},
    restricted: none,
} as IWorkHoursValue;
