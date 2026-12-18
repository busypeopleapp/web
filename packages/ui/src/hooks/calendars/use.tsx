import React from 'react';

import CalendarsContext from '@busypeople/ui/hooks/calendars/context';

/** The user's calendars, from {@link CalendarsContext}. */
const useCalendars = () => React.useContext(CalendarsContext);
export default useCalendars;
