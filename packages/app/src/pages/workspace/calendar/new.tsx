import { Navigate, useSearchParams } from 'react-router';

import { periodPath } from '@busypeople/app/pages/workspace/calendar/paths';
import { loadLastCalendar } from '@busypeople/app/pages/workspace/calendar/shown-projects';
import { readNewEvent } from '@busypeople/lib/calendars/new-event';
import { weekStart } from '@busypeople/lib/calendars/range';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * A new event asked for by a link (`/calendar/new?new=<start>/<end>&with=…`,
 * see `newEventHref`): the user's calendar at that week, where the board
 * opens it. Their default calendar, else the last one opened, else the
 * first they can write in; the calendars' home when there's none, or the
 * link asks for nothing.
 */
const NewEvent = () => {
    const { locale } = useI18N();
    const [params] = useSearchParams();
    const { workspace } = useWorkspace();
    const { calendars, enabled, failed } = useCalendars();
    const { ready } = useWorkspaceSettings();

    // Until the list is read: calendars on, everyone has their own one.
    if (!ready || (enabled && !calendars.length && !failed)) {
        return <Skeleton className={cn('h-24', 'w-full')} />;
    }

    const asked = readNewEvent(params);
    const editable = calendars.filter((c) => c.can_edit);
    const last = workspace ? loadLastCalendar(workspace.id) : null;
    const calendar =
        editable.find((c) => c.default) ??
        editable.find((c) => c.id === last) ??
        editable[0];
    if (!asked || !calendar) return <Navigate replace to="/calendar/home" />;

    const week = periodPath(
        calendar.id,
        'week',
        asked.start,
        weekStart(locale.code),
    );
    return <Navigate replace to={`${week}?${params.toString()}`} />;
};

export default NewEvent;
