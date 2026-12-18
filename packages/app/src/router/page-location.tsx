import * as React from 'react';
import { Outlet, useLocation } from 'react-router';

import PageLocationContext from '@busypeople/ui/hooks/page-location/context';

/**
 * Above every route: tells the components of `@busypeople/ui`, which know
 * no router, where the user is.
 */
export function PageLocation() {
    const { pathname, search } = useLocation();
    const value = React.useMemo(
        () => ({ pathname, search }),
        [pathname, search],
    );
    return (
        <PageLocationContext.Provider value={value}>
            <Outlet />
        </PageLocationContext.Provider>
    );
}
