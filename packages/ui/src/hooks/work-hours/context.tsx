import React from 'react';

import type { WorkRestriction } from '@busypeople/lib/work-hours/schedule';
import type { WorkspacesWorkHoursOutput } from '@busypeople/server/client/api';
import defaultValue from '@busypeople/ui/hooks/work-hours/default';

import type { DateTime } from 'luxon';

export interface IWorkHoursValue {
    /** Whether a restriction applies to the current user (on, not exempt). */
    applies: Record<WorkRestriction, boolean>;
    /** The working hours, the server's defaults until read. */
    hours: WorkspacesWorkHoursOutput;
    /** The current user is exempt from the restrictions. */
    isExempt: boolean;
    /** It is working hours now (read in the workspace's time zone). */
    isWorkingNow: boolean;
    /** When the working state changes next, in the viewer's zone. */
    nextChange: DateTime | null;
    /** The hours were read (or failed to be: defaults kept). */
    ready: boolean;
    /** Reads the hours again (after an admin saved them, or a refusal). */
    refresh: () => void;
    /** Whether a restriction refuses the current user's actions right now. */
    restricted: Record<WorkRestriction, boolean>;
}

const WorkHoursContext = React.createContext<IWorkHoursValue>(defaultValue);
WorkHoursContext.displayName = '@busypeople/ui/work-hours';

export default WorkHoursContext;
