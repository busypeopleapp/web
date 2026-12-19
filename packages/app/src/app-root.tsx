import type * as React from 'react';
import { MemoryRouter } from 'react-router';

import { App } from '@busypeople/app/App';
import { WorkspaceProviders } from '@busypeople/app/layouts/workspace-providers';
import type { IPlatform } from '@busypeople/app/platform/context';
import PlatformProvider from '@busypeople/app/platform/provider';
import { useRouteSet } from '@busypeople/app/router/route-set';
import { Toaster } from '@busypeople/ui/components/sonner';
import {
    BusypeopleProvider,
    type IBusypeopleProviderProps,
} from '@busypeople/ui/hooks';
import TransportContext, {
    type ITransport,
} from '@busypeople/ui/hooks/transport/context';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';

export interface IAppRootProps extends Omit<
    IBusypeopleProviderProps,
    'appDomain' | 'host'
> {
    /** What runs the app, and which workspace is open in it. */
    platform: IPlatform;
    /**
     * How the server is reached, the same object on every render; the
     * browser's requests and sockets by default.
     */
    transport?: ITransport;
}

/** The browser's own requests and sockets. */
const BROWSER_TRANSPORT: ITransport = {};

/**
 * The whole app for members and admins, for an entry point to render: its
 * providers, then the pages. The platform says which workspace to open.
 */
export function AppRoot({
    platform,
    transport = BROWSER_TRANSPORT,
    ...props
}: IAppRootProps) {
    return (
        <PlatformProvider platform={platform}>
            <TransportContext.Provider value={transport}>
                <BusypeopleProvider
                    {...props}
                    appDomain={platform.appDomain}
                    host={platform.host}
                >
                    <App />
                </BusypeopleProvider>
            </TransportContext.Provider>
        </PlatformProvider>
    );
}

/**
 * The content of a workspace the user may use now: nothing while it
 * loads, signed out, locked, read only, or without a workspace (the
 * platform closes its window then).
 */
function WhenUsable({
    children,
    ring,
}: React.PropsWithChildren<{ ring: boolean }>) {
    const routeSet = useRouteSet();
    const { readOnly } = useWorkspaceState();
    if (routeSet !== 'authenticated' || readOnly) return null;
    return (
        // A router of its own, from `/`: what the content renders links
        // through it.
        <MemoryRouter>
            <WorkspaceProviders ring={ring}>{children}</WorkspaceProviders>
        </MemoryRouter>
    );
}

/**
 * A workspace's providers, as the app's pages have them (`AppRoot`'s, then
 * the dashboard's: realtime, emoji, E2EE, settings, work hours, calendars,
 * chats, backup, private chats, calls, references, notifications), around
 * content the platform renders itself: the desktop's call window, with
 * `CallLayer` (`layout="page"`).
 *
 * No pages: signed out, a locked or read-only workspace, nothing is
 * rendered, and the platform closes its window. The content is in a
 * memory router at `/`, and a link followed there only changes that
 * router's location: the platform handles its own navigation by watching
 * it (`useLocation` in the content) and opening the page in its main
 * window. `ring={false}`: calls don't ring in it (no ringtone, no
 * incoming-call dialog), as in the desktop's call window, whose main
 * window rings and shows the system notification.
 *
 * Several may run in one page beside an `AppRoot` (the desktop's
 * workspaces not shown, alive for their notifications, unread counts and
 * calls). On one origin, give each a `storageScope` (its workspace's id)
 * so their stored keys stay apart, and `setsTimeZone={false}` to those
 * not shown: the page has one time zone, the shown workspace's.
 */
export function WorkspaceRoot({
    children,
    platform,
    ring = true,
    transport = BROWSER_TRANSPORT,
    ...props
}: IAppRootProps & {
    children: React.ReactNode;
    /**
     * Whether calls ring in it: the ringtone, the blinking title and the
     * call ringing in `useCalls().incoming`.
     *
     * @defaultValue true
     */
    ring?: boolean;
}) {
    return (
        <PlatformProvider platform={platform}>
            <TransportContext.Provider value={transport}>
                <BusypeopleProvider
                    {...props}
                    appDomain={platform.appDomain}
                    host={platform.host}
                >
                    <WhenUsable ring={ring}>{children}</WhenUsable>
                    <Toaster closeButton position="bottom-right" />
                </BusypeopleProvider>
            </TransportContext.Provider>
        </PlatformProvider>
    );
}
