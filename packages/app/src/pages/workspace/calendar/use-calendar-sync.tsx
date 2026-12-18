import * as React from 'react';

import type { CalendarSync } from '@busypeople/lib/calendars/settings';
import {
    isForbiddenError,
    isPlanLimitError,
} from '@busypeople/lib/error/service.error';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';

/** Why external calendar sync is off: the plan, or the admins. */
export type SyncOff = Exclude<CalendarSync, 'available'>;

/**
 * External calendar sync (`.ics` links and CalDAV app passwords) for the
 * panels that make them:
 * - `ready`: the workspace settings were read (nothing to show before);
 * - `off`: why sync is off, `null` when it is available;
 * - `refused`: to call with a create's error: a `403` means the plan or
 *   the setting changed while the page was open, so the settings are read
 *   again. `PlanLimit` switches to the upgrade hint at once.
 */
export function useCalendarSync() {
    const { calendars, ready, reload } = useWorkspaceSettings();
    // Refused by the plan before the settings say so.
    const [planRefused, setPlanRefused] = React.useState(false);
    const sync = calendars.sync;
    // Available again: no longer refused.
    React.useEffect(() => {
        if (sync === 'available') setPlanRefused(false);
    }, [sync]);
    const off: null | SyncOff =
        sync !== 'available' ? sync : planRefused ? 'plan' : null;

    const refused = React.useCallback(
        (err: unknown) => {
            if (isPlanLimitError(err)) {
                setPlanRefused(true);
                reload();
            } else if (isForbiddenError(err)) {
                reload();
            }
        },
        [reload],
    );

    return { off: ready ? off : null, ready, refused };
}
