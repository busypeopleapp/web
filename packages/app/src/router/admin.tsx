import type { RouteObject } from 'react-router';
import { Navigate } from 'react-router';

import AdminDashboardLayoutRoute from '@busypeople/app/layouts/admin-dashboard';
import SingleLayoutRoute from '@busypeople/app/layouts/single';
import { lazy } from '@busypeople/app/router/lazy';
import { cn } from '@busypeople/ui/lib/utils';

export const adminRoutes: RouteObject[] = [
    {
        children: [
            {
                ...lazy(() => import('@busypeople/app/pages/admin/settings')),
                path: '/instance/settings',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/admin/plans')),
                path: '/instance/plans',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/admin/sign-in')),
                path: '/instance/sign-in',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/admin/storages')),
                path: '/instance/storages',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/admin/storages/create'),
                ),
                path: '/instance/new/storage',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/admin/storages/edit'),
                ),
                path: '/instance/storages/:id',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/admin/call-nodes')),
                path: '/instance/nodes',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/admin/plans/new')),
                path: '/instance/new/plan',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/admin/plans/edit')),
                path: '/instance/plans/:id',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/admin/users')),
                path: '/instance/users',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/admin/users/create'),
                ),
                path: '/instance/new/user',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/admin/users/edit')),
                path: '/instance/users/:id',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/admin/workspaces')),
                path: '/instance/workspaces',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/admin/workspaces/create'),
                ),
                path: '/instance/new/workspace',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/admin/workspaces/edit'),
                ),
                path: '/instance/workspaces/:id',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/common/preferences'),
                ),
                path: '/preferences',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/common/security')),
                path: '/preferences/security',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/common/exports')),
                path: '/exports',
            },
            {
                // No workspace on the instance's address: its workspaces
                // instead of a workspace's home.
                element: <Navigate replace to="/instance/workspaces" />,
                path: '/',
            },
        ],
        element: <AdminDashboardLayoutRoute />,
    },
    {
        children: [
            {
                // An app's sign-in (desktop, mobile, command line): its
                // session is outside any workspace, as the admin's here.
                ...lazy(
                    () => import('@busypeople/app/pages/common/app-authorize'),
                ),
                path: '/app/authorize',
            },
            {
                // Where the app's loopback server sends the browser once it
                // has its code.
                ...lazy(
                    () => import('@busypeople/app/pages/common/app-authorized'),
                ),
                path: '/app/authorized',
            },
        ],
        element: <SingleLayoutRoute contentClassName={cn('bg-transparent')} />,
    },
    {
        element: <Navigate replace to="/" />,
        path: '*',
    },
];
