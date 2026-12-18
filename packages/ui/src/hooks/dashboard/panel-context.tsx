import React from 'react';

/**
 * Where a page may render into the sidebar's panel: the element of the
 * active module's slot (a module with `slot`), the one shown. Null when
 * there's none.
 */
export const DashboardPanelContext = React.createContext<HTMLElement | null>(
    null,
);
DashboardPanelContext.displayName = '@busypeople/ui/dashboard-panel';

/**
 * Registers a module's slot element (the desktop panel's, the mobile
 * drawer's); returns its cleanup. Null outside a dashboard.
 */
export const DashboardPanelSlotContext = React.createContext<
    ((element: HTMLElement | null) => (() => void) | undefined) | null
>(null);
DashboardPanelSlotContext.displayName = '@busypeople/ui/dashboard-panel-slot';
