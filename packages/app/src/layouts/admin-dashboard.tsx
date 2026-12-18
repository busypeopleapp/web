import React from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import RealtimeProvider from '@busypeople/ui/hooks/realtime/provider';
import type { INavModule } from '@busypeople/ui/layout/dashboard';
import { Dashboard } from '@busypeople/ui/layout/dashboard';

const RouterLink = React.forwardRef<
    HTMLAnchorElement,
    React.ComponentPropsWithRef<'a'>
>(({ href, ...props }, ref) => <Link ref={ref} to={href ?? '#'} {...props} />);
RouterLink.displayName = 'RouterLink';

import { LogOutDialog } from '@busypeople/app/layouts/log-out-dialog';
import { useUpdateNotice } from '@busypeople/app/layouts/use-update-notice';

import {
    Archive,
    Blocks,
    Building2,
    CreditCard,
    Database,
    FolderDown,
    LogIn,
    LogOut,
    ServerIcon,
    Settings,
    Sliders,
    SlidersHorizontal,
    Store,
    Users,
    LockKeyhole,
} from 'lucide-react';

const AdminDashboardLayoutRoute = () => {
    const { __, __p } = useI18N();

    const [loggingOut, setLoggingOut] = React.useState(false);
    // A new version deployed: by the settings, or a toast on a phone.
    const update = useUpdateNotice();

    // Preferences and log out, in their own menu at the bottom of the rail.
    const settings: INavModule = {
        icon: Settings,
        id: 'settings',
        label: __p('navigation', 'Settings'),
        sections: [
            {
                items: [
                    {
                        href: '/preferences',
                        icon: SlidersHorizontal,
                        label: __p('navigation-utilities', 'Preferences'),
                    },
                    {
                        href: '/preferences/security',
                        icon: LockKeyhole,
                        label: __p('navigation-settings', 'Security'),
                    },
                    {
                        href: '/exports',
                        icon: FolderDown,
                        label: __p('navigation-settings', 'My exports'),
                    },
                ],
                title: __p('navigation-settings', 'Account'),
            },
            {
                items: [
                    {
                        icon: LogOut,
                        label: __('Log out'),
                        // Asks first (LogOutDialog).
                        onClick: () => setLoggingOut(true),
                    },
                ],
            },
        ],
    };

    const navModules: INavModule[] = [
        {
            icon: ServerIcon,
            id: 'instance',
            label: __p('navigation', 'Instance'),
            sections: [
                {
                    items: [
                        {
                            href: '/instance/settings',
                            icon: Sliders,
                            label: __p('navigation-instance', 'Settings'),
                        },
                        {
                            href: '/instance/plans',
                            icon: CreditCard,
                            label: __p('navigation-instance', 'Plans'),
                        },
                        {
                            href: '/instance/sign-in',
                            icon: LogIn,
                            label: __p('navigation-instance', 'Sign-in'),
                        },
                    ],
                    title: __p('navigation-instance', 'General'),
                },
                {
                    items: [
                        {
                            href: '/instance/storages',
                            icon: Database,
                            label: __p('navigation-instance', 'Storages'),
                        },
                        {
                            href: '/instance/backup',
                            icon: Archive,
                            label: __p('navigation-instance', 'Backup'),
                        },
                    ],
                    title: __p('navigation-instance', 'Data'),
                },
                {
                    items: [
                        {
                            href: '/instance/storage',
                            icon: Blocks,
                            label: __p('navigation-instance', 'Plugins'),
                        },
                    ],
                    title: __p('navigation-instance', 'Extend'),
                },
            ],
        },
        {
            icon: Store,
            id: 'tenants',
            label: __p('navigation', 'Tenants'),
            sections: [
                {
                    items: [
                        {
                            activePrefix: '/instance/workspaces',
                            href: '/instance/workspaces',
                            icon: Building2,
                            label: __p('navigation-instance', 'Workspaces'),
                        },
                        {
                            activePrefix: '/instance/users',
                            href: '/instance/users',
                            icon: Users,
                            label: __p('navigation-instance', 'Users'),
                        },
                    ],
                },
            ],
        },
    ];

    const { pathname } = useLocation();

    // The socket also ends the session when the server does.
    return (
        <RealtimeProvider>
            <Dashboard
                admin
                currentLocation={pathname}
                linkComponent={RouterLink}
                modules={navModules}
                rail={update}
                settings={settings}
            >
                <Outlet />
            </Dashboard>
            <LogOutDialog open={loggingOut} onOpenChange={setLoggingOut} />
        </RealtimeProvider>
    );
};

export default AdminDashboardLayoutRoute;
