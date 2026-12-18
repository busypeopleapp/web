import React from 'react';

type SidebarContextProps = {
    state: 'expanded' | 'collapsed';
    open: boolean;
    setOpen: (open: boolean) => void;
    openMobile: boolean;
    setOpenMobile: (open: boolean) => void;
    isMobile: boolean;
    toggleSidebar: () => void;
};

/** State of the sidebar, provided by `SidebarProvider`. */
const SidebarContext = React.createContext<SidebarContextProps | null>(null);
SidebarContext.displayName = '@busypeople/ui/sidebar';

export default SidebarContext;

export type { SidebarContextProps };
