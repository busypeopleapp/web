import React from 'react';

import { DashboardPanelContext } from '@busypeople/ui/hooks/dashboard/panel-context';

/**
 * The element of the sidebar panel's slot, for a page to render into it
 * with a portal (its own navigation: the documents' tree). Null when the
 * active module has no slot.
 */
const useDashboardPanel = () => React.useContext(DashboardPanelContext);
export default useDashboardPanel;
