import type { RouteObject } from 'react-router';
import { Navigate } from 'react-router';

import SingleLayoutRoute from '@busypeople/app/layouts/single';
import { lazy } from '@busypeople/app/router/lazy';

/**
 * Signed in on the instance's address (`admin.<app domain>`), outside
 * any workspace, not an instance admin: the account page (their
 * workspaces, their exports), the exports themselves, Security (their
 * password, second factors and sessions; the recovery mail links there),
 * and an app's sign-in, which only says it's for instance admins.
 */
export const accountRoutes: RouteObject[] = [
    {
        children: [
            {
                ...lazy(() => import('@busypeople/app/pages/account')),
                path: '/',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/common/exports')),
                path: '/exports',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/common/security')),
                path: '/preferences/security',
            },
            {
                // An app's sign-in: only instance admins may hand theirs
                // over here, so the server refuses (NotInstanceAdmin) and
                // the page says so.
                ...lazy(
                    () => import('@busypeople/app/pages/common/app-authorize'),
                ),
                path: '/app/authorize',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/common/app-authorized'),
                ),
                path: '/app/authorized',
            },
            {
                element: <Navigate replace to="/" />,
                path: '*',
            },
        ],
        element: <SingleLayoutRoute />,
    },
];
