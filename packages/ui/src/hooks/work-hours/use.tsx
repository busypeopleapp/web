import React from 'react';

import WorkHoursContext from '@busypeople/ui/hooks/work-hours/context';

/**
 * The current workspace's working hours and what they refuse to the current
 * user right now, from the nearest `WorkHoursProvider`.
 */
const useWorkHours = () => React.useContext(WorkHoursContext);
export default useWorkHours;
