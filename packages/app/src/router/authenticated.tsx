import type { RouteObject } from 'react-router';
import { Navigate } from 'react-router';

import DashboardLayoutRoute from '@busypeople/app/layouts/dashboard';
import SingleLayoutRoute from '@busypeople/app/layouts/single';
import { lazy } from '@busypeople/app/router/lazy';
import { cn } from '@busypeople/ui/lib/utils';

export const authenticatedRoutes: RouteObject[] = [
    {
        children: [
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/common/preferences/index'),
                ),
                path: '/preferences',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/common/encryption/index'),
                ),
                path: '/preferences/encryption',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/common/calls')),
                path: '/preferences/calls',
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
                ...lazy(
                    () => import('@busypeople/app/pages/common/connected-apps'),
                ),
                path: '/preferences/connected-apps',
            },
            {
                ...lazy(() => import('@busypeople/app/pages/common/licences')),
                path: '/licences',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/calendar/index'),
                ),
                path: '/calendar',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/calendar/index'),
                ),
                path: '/calendar/:calendarId',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/calendar/index'),
                ),
                path: '/calendar/:calendarId/:unit/:value',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/calendar/home'),
                ),
                path: '/calendar/home',
            },
            {
                // A new event asked for by a link (someone's next free slot).
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/calendar/new'),
                ),
                path: '/calendar/new',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/calendar/shared'),
                ),
                path: '/calendar/shared',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/projects/list'),
                ),
                path: '/projects',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/projects/create'),
                ),
                path: '/new/project',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/project-groups/list'),
                ),
                path: '/project-groups',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/project-groups/create'),
                ),
                path: '/new/project-group',
            },
            {
                // Loads the group from its slug for every page below.
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/project-groups/group-route'),
                ),
                children: [
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/project-groups/overview'),
                        ),
                        index: true,
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/project-groups/members'),
                        ),
                        path: 'members',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/project-groups/admin'),
                        ),
                        path: 'admin',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/project-groups/labels'),
                        ),
                        path: 'labels',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/project-groups/statuses'),
                        ),
                        path: 'statuses',
                    },
                ],
                path: '/project-groups/:groupSlug',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/workspace/chats/index'),
                ),
                path: '/chats',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/settings/index'),
                ),
                path: '/workspace/settings',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/workspace/emoji/index'),
                ),
                path: '/workspace/emoji',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/domains/index'),
                ),
                path: '/workspace/domains',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/identity-providers/index'),
                ),
                path: '/workspace/identity-providers',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/members/index'),
                ),
                path: '/workspace/members',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/guests/index'),
                ),
                path: '/workspace/guests',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/groups/index'),
                ),
                path: '/workspace/groups',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/integrations/index'),
                ),
                path: '/workspace/integrations',
            },
            {
                // An integration; its setup sends the browser back here.
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/integrations/page'),
                ),
                path: '/workspace/integrations/:integrationId',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/start-here/index'),
                ),
                path: '/workspace/start-here',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/chats/directory'),
                ),
                path: '/chats/directory',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/chats/search'),
                ),
                path: '/chats/search',
            },
            {
                // The direct chat with someone (a user's card links here).
                ...lazy(
                    () => import('@busypeople/app/pages/workspace/chats/with'),
                ),
                path: '/chats/with/:userId',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/workspace/chats/chat'),
                ),
                path: '/chats/:chatId',
            },
            {
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/notifications/index'),
                ),
                path: '/notifications',
            },
            {
                // The user's reminders, and one of them opened over the list.
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/reminders/index'),
                ),
                path: '/reminders/:reminderId?',
            },
            {
                // The inbox's first address.
                element: <Navigate replace to="/notifications" />,
                path: '/inbox',
            },
            {
                // Folders and pages: the tree beside the one opened.
                ...lazy(
                    () => import('@busypeople/app/pages/workspace/docs/layout'),
                ),
                children: [
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/docs/index'),
                        ),
                        index: true,
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/docs/folder'),
                        ),
                        path: 'folders/:folderId',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/docs/trash'),
                        ),
                        path: 'trash',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/docs/labels'),
                        ),
                        path: 'labels',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/docs/search'),
                        ),
                        path: 'search',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/docs/page'),
                        ),
                        path: ':documentId',
                    },
                ],
                path: '/docs',
            },
            {
                // A document where it's shown: a description in its task
                // or milestone (links from notifications, chips).
                ...lazy(
                    () => import('@busypeople/app/pages/workspace/docs/open'),
                ),
                path: '/docs/:documentId/open',
            },
            {
                // Short task URL, from the task number alone.
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/projects/tasks/goto'),
                ),
                path: '/tasks/:taskNumber',
            },
            {
                // Every project page: loads the project from its slug.
                ...lazy(
                    () =>
                        import('@busypeople/app/pages/workspace/projects/project-route'),
                ),
                children: [
                    {
                        // Project page layout: header and tabs, with one
                        // child route per tab.
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/projects/home'),
                        ),
                        children: [
                            {
                                ...lazy(
                                    () =>
                                        import('@busypeople/app/pages/workspace/projects/overview'),
                                ),
                                index: true,
                            },
                            {
                                ...lazy(
                                    () =>
                                        import('@busypeople/app/pages/workspace/projects/kanban'),
                                ),
                                path: 'kanban',
                            },
                            {
                                ...lazy(
                                    () =>
                                        import('@busypeople/app/pages/workspace/projects/tasks/list'),
                                ),
                                path: 'tasks',
                            },
                            {
                                ...lazy(
                                    () =>
                                        import('@busypeople/app/pages/workspace/projects/calendar'),
                                ),
                                path: 'calendar',
                            },
                            {
                                ...lazy(
                                    () =>
                                        import('@busypeople/app/pages/workspace/projects/documents'),
                                ),
                                path: 'documents',
                            },
                            {
                                ...lazy(
                                    () =>
                                        import('@busypeople/app/pages/workspace/projects/boards'),
                                ),
                                path: 'boards/:boardSlug',
                            },
                        ],
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/projects/members'),
                        ),
                        path: 'members',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/projects/activities'),
                        ),
                        path: 'activities',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/projects/admin'),
                        ),
                        path: 'admin',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/projects/labels/page'),
                        ),
                        path: 'labels',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/projects/tasks/create'),
                        ),
                        path: 'new/task',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/projects/tasks/details'),
                        ),
                        path: 'tasks/:taskRef',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/projects/milestones/list'),
                        ),
                        path: 'milestones',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/projects/milestones/create'),
                        ),
                        path: 'new/milestone',
                    },
                    {
                        ...lazy(
                            () =>
                                import('@busypeople/app/pages/workspace/projects/milestones/details'),
                        ),
                        path: 'milestones/:milestoneId',
                    },
                ],
                path: '/projects/:projectSlug',
            },
            {
                ...lazy(
                    () => import('@busypeople/app/pages/workspace/home/home'),
                ),
                path: '/',
            },
            {
                // The workspace at a glance.
                ...lazy(
                    () => import('@busypeople/app/pages/workspace/pulse/pulse'),
                ),
                path: '/pulse',
            },
        ],
        element: <DashboardLayoutRoute />,
    },
    {
        // An AI app's authorization request (MCP), outside the workspace's
        // chrome and its providers (no encryption unlock).
        children: [
            {
                ...lazy(() => import('@busypeople/app/pages/common/consent')),
                path: '/consent',
            },
            {
                // An app's sign-in (desktop, mobile, command line), in the
                // browser: the user chooses to open the app, which gets its own
                // session.
                ...lazy(
                    () => import('@busypeople/app/pages/common/app-authorize'),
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
                // A provider's answer: a link, or a confirmation it was the
                // user (re-authentication).
                ...lazy(
                    () => import('@busypeople/app/pages/common/auth-callback'),
                ),
                path: '/auth/callback',
            },
        ],
        // Cards only: no box behind them, the animation shows around.
        element: <SingleLayoutRoute contentClassName={cn('bg-transparent')} />,
    },
    {
        element: <Navigate replace to="/" />,
        path: '*',
    },
];
