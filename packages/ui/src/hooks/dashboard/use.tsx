import React from 'react';

import DashboardContext from '@busypeople/ui/hooks/dashboard/context';

/**
 * Atomic setters for the page metadata rendered in the dashboard header.
 * Most pages should prefer `useDashboardPage` for the typical
 * "set on mount, clear on unmount" pattern.
 */
const useDashboard = () => React.useContext(DashboardContext);
export default useDashboard;
