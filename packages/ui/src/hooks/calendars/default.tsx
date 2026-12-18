import type { ICalendarsValue } from '@busypeople/ui/hooks/calendars/context';

export default {
    calendars: [],
    enabled: false,
    failed: false,
    loading: false,
    refresh: () => undefined,
    touch: () => undefined,
    versions: new Map(),
} as ICalendarsValue;
