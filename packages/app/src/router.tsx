import type { RouteObject } from 'react-router';

import SingleLayoutRoute from '@busypeople/app/layouts/single';
import { lazy } from '@busypeople/app/router/lazy';
import { cn } from '@busypeople/ui/lib/utils';

export { accountRoutes } from '@busypeople/app/router/account';
export { adminRoutes } from '@busypeople/app/router/admin';
export { authenticatedRoutes } from '@busypeople/app/router/authenticated';
export { unauthenticatedRoutes } from '@busypeople/app/router/unauthenticated';

export const workspaceErrorRoutes: RouteObject[] = [
    {
        children: [
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/anonymous/workspace-error'),
                ),
                path: '*',
            },
        ],
        element: <SingleLayoutRoute />,
    },
];

/**
 * A locked workspace: one page instead of the app, whatever the path; and
 * the user's exports, account-wide, which still work.
 */
export const lockedRoutes: RouteObject[] = [
    {
        children: [
            {
                ...lazy(() => import('@busypeople/app/pages/common/exports')),
                path: '/exports',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/locked/locked'),
                ),
                path: '*',
            },
        ],
        element: <SingleLayoutRoute />,
    },
];

/**
 * A session that must add a second factor first: that page, whatever the
 * path; nothing else is served to it.
 */
export const restrictedRoutes: RouteObject[] = [
    {
        children: [
            {
                ...lazy(
                    () => import('@busypeople/app/pages/common/mfa-enrollment'),
                ),
                path: '*',
            },
        ],
        element: <SingleLayoutRoute />,
    },
];

export const loadingRoutes: RouteObject[] = [
    {
        children: [
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/anonymous/loading/loading'),
                ),
                path: '*',
            },
        ],
        element: <SingleLayoutRoute contentClassName={cn('bg-transparent')} />,
    },
];
