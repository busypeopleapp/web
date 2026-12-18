import type { RouteObject } from 'react-router';
import { Navigate } from 'react-router';

import SingleLayoutRoute from '@busypeople/app/layouts/single';
import { lazy } from '@busypeople/app/router/lazy';

/**
 * Signed in on the instance's address (`admin.<app domain>`), outside
 * any workspace, not an instance admin: the account page (their
 * workspaces, their exports), the exports themselves, and Security (their
 * password, second factors and sessions; the recovery mail links there).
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
                element: <Navigate replace to="/" />,
                path: '*',
            },
        ],
        element: <SingleLayoutRoute />,
    },
];
