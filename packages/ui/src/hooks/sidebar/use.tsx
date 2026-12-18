import React from 'react';

import SidebarContext from '@busypeople/ui/hooks/sidebar/context';

/**
 * Hook to access the sidebar context (state, toggle, open/close).
 *
 * Must be called inside a SidebarProvider.
 *
 * @throws If used outside of a SidebarProvider.
 */
const useSidebar = () => {
    const context = React.useContext(SidebarContext);
    if (!context) {
        throw new Error('useSidebar must be used within a SidebarProvider.');
    }

    return context;
};

export default useSidebar;
