import type { RouteObject } from 'react-router';

import SingleLayoutRoute from '@busypeople/app/layouts/single';
import { lazy } from '@busypeople/app/router/lazy';
import { ToLogin } from '@busypeople/app/router/to-login';
import { cn } from '@busypeople/ui/lib/utils';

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
                // An app's sign-in (desktop, mobile, command line): signing in
                // here keeps the URL, and the page that opens the app follows.
                ...lazy(
                    () => import('@busypeople/app/pages/anonymous/login/login'),
                ),
                path: '/app/authorize',
            },
            {
                // Where an app's loopback server sends the browser
                // once it has its code.
                ...lazy(
                    () => import('@busypeople/app/pages/common/app-authorized'),
                ),
                path: '/app/authorized',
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
        // Cards only: no box behind them, the animation shows around.
        element: <SingleLayoutRoute contentClassName={cn('bg-transparent')} />,
    },
];
