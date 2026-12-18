import type { RouteObject } from 'react-router';

import SingleLayoutRoute from '@busypeople/app/layouts/single';
import { lazy } from '@busypeople/app/router/lazy';
import { ToLogin } from '@busypeople/app/router/to-login';

export const unauthenticatedRoutes: RouteObject[] = [
    {
        children: [
            {
                element: <ToLogin />,
                path: '/',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/anonymous/login/login'),
                ),
                path: '/login',
            },
            {
                // An AI app's authorization request (MCP): signing in here
                // keeps the URL, and the consent page follows.
                ...lazy(
                    () => import('@busypeople/app/pages/anonymous/login/login'),
                ),
                path: '/consent',
            },
            {
                // A mail's link to the user's exports: signing in here
                // keeps the URL, and the exports follow.
                ...lazy(
                    () => import('@busypeople/app/pages/anonymous/login/login'),
                ),
                path: '/exports',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/anonymous/login/recover-1'),
                ),
                path: '/recover-1',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/anonymous/login/recover-2'),
                ),
                path: '/recover-2',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/anonymous/login/recover-3'),
                ),
                path: '/recover-3/:token',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/anonymous/login/recover-4'),
                ),
                path: '/recover-4',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/anonymous/login/activate'),
                ),
                path: '/activate/:token',
            },
            {
                // A provider's answer to a sign-in or an activation.
                ...lazy(
                    () => import('@busypeople/app/pages/common/auth-callback'),
                ),
                path: '/auth/callback',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/anonymous/notfound'),
                ),
                path: '*',
            },
        ],
        element: <SingleLayoutRoute />,
    },
];
