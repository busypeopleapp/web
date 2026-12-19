import '@xyflow/react/dist/style.css';

import { useEffect, useMemo, useRef } from 'react';
import { matchRoutes, type RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import RouteError from '@busypeople/app/pages/common/route-error';
import usePlatform from '@busypeople/app/platform/use';
import {
    accountRoutes,
    adminRoutes,
    authenticatedRoutes,
    unauthenticatedRoutes,
    loadingRoutes,
    lockedRoutes,
    restrictedRoutes,
    workspaceErrorRoutes,
} from '@busypeople/app/router';
import { PageLocation } from '@busypeople/app/router/page-location';
import { type RouteSet, useRouteSet } from '@busypeople/app/router/route-set';
import { Toaster } from '@busypeople/ui/components/sonner';
import useLogger from '@busypeople/ui/hooks/logger/use';

const routeSets: Record<RouteSet, RouteObject[]> = {
    account: accountRoutes,
    admin: adminRoutes,
    anonymous: unauthenticatedRoutes,
    authenticated: authenticatedRoutes,
    loading: loadingRoutes,
    locked: lockedRoutes,
    restricted: restrictedRoutes,
    workspaceError: workspaceErrorRoutes,
};

// The route sets of a signed-in user.
const SIGNED_IN: ReadonlySet<RouteSet> = new Set<RouteSet>([
    'account',
    'admin',
    'authenticated',
    'locked',
    'restricted',
]);

/**
 * Whether the signed-out pages have a page at this path (not the catch-all
 * not-found).
 *
 * @param pathname - The path.
 */
function isSignedOutPage(pathname: string): boolean {
    const matches = matchRoutes(unauthenticatedRoutes, pathname);
    return Boolean(matches) && matches?.at(-1)?.route.path !== '*';
}

export function App() {
    const { getLogger } = useLogger();
    const { routing } = usePlatform();
    const routeSet = useRouteSet();

    const previousSet = useRef(routeSet);
    const router = useMemo(() => {
        // Signed out (here, elsewhere, by the server): the page the user was
        // on is not a signed-out page, to the sign-in instead of a not-found.
        // Before the router reads the address, so it never shows.
        if (
            routeSet === 'anonymous' &&
            SIGNED_IN.has(previousSet.current) &&
            !isSignedOutPage(routing.pathname())
        ) {
            routing.replacePath('/login');
        }
        previousSet.current = routeSet;
        return routing.createRouter([
            // Pathless root: catches what any route throws, and logs it.
            {
                children: routeSets[routeSet],
                element: <PageLocation />,
                errorElement: <RouteError />,
            },
        ]);
    }, [routeSet, routing]);

    // Log the route set, then every completed navigation.
    useEffect(() => {
        const logger = getLogger('@busypeople/app/App:router');
        const where = (location: { pathname: string; search: string }) =>
            `${location.pathname}${location.search}`;

        let current = where(router.state.location);
        logger.debug('routes switched', { path: current, set: routeSet });

        return router.subscribe((state) => {
            if (state.navigation.state !== 'idle') return;
            const next = where(state.location);
            if (next === current) return;
            current = next;
            logger.trace('route changed', { path: next });
        });
    }, [getLogger, router, routeSet]);

    // Keyed by the route set: RouterProvider keeps the previous router's
    // state for its first render, and route ids repeat across sets, so the
    // new router would briefly render another route (anonymous pages hit
    // the `/` redirect to /login).
    return (
        <>
            <RouterProvider key={routeSet} router={router} />
            {/* Outside the router: toasts outlive a route set switch. */}
            <Toaster closeButton position="bottom-right" />
        </>
    );
}
