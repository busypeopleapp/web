import React from 'react';

/** Where the user is in the app. */
export interface IPageLocation {
    pathname: string;
    /** The query, with its `?`; empty without one. */
    search: string;
}

/**
 * Where the user is, from the app's router; null outside of one. The
 * browser's address doesn't always say it: the desktop app keeps it in
 * memory.
 */
const PageLocationContext = React.createContext<IPageLocation | null>(null);
PageLocationContext.displayName = '@busypeople/ui/page-location';

export default PageLocationContext;
