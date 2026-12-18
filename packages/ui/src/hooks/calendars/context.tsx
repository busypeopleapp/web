import React from 'react';

import type { CalendarsCalendarOutput as Calendar } from '@busypeople/server/client/api';
import defaultValue from '@busypeople/ui/hooks/calendars/default';

export interface ICalendarsValue {
    /** The user's calendar list: theirs (default first), shared, others'. */
    calendars: Calendar[];
    /** Calendars are on in the workspace (else: no calendar UI). */
    enabled: boolean;
    /** The list couldn't be read. */
    failed: boolean;
    loading: boolean;
    /** Reads the list again (after a change made here). */
    refresh: () => void;
    /**
     * Something changed here (an event saved, answered, removed): every
     * calendar's events are read again, wherever they show.
     */
    touch: () => void;
    /**
     * How many times each calendar's events changed since loaded (live
     * updates): its events are read again when it moves.
     */
    versions: ReadonlyMap<string, number>;
}

const CalendarsContext = React.createContext<ICalendarsValue>(defaultValue);
CalendarsContext.displayName = '@busypeople/ui/calendars';

export default CalendarsContext;
