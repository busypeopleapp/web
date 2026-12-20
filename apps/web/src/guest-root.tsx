import * as React from 'react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import SingleLayoutRoute from '@busypeople/app/layouts/single';
import RouteError from '@busypeople/app/pages/common/route-error';
import GuestCallPage from '@busypeople/app/pages/guest/call';
import GuestEventPage from '@busypeople/app/pages/guest/event';
import InvalidLink from '@busypeople/app/pages/guest/invalid-link';
import GuestPagePage from '@busypeople/app/pages/guest/page';
import PlatformProvider from '@busypeople/app/platform/provider';
import { webClientHeader } from '@busypeople/lib/http/client-header';
import LocalStorage from '@busypeople/lib/storage/LocalStorage';
import PrefixedStorage from '@busypeople/lib/storage/PrefixedStorage';
import GuestsProvider from '@busypeople/ui/hooks/guests/provider';
import I18NProvider from '@busypeople/ui/hooks/i18n/provider';
import LoggerProvider from '@busypeople/ui/hooks/logger/provider';
import StorageProvider from '@busypeople/ui/hooks/storage/provider';
import { ThemeProvider } from '@busypeople/ui/hooks/theme/provider';
import { keepCallSetupApart } from '@busypeople/ui/lib/call-setup-storage';
import { cn } from '@busypeople/ui/lib/utils';
import { webConfig } from '@busypeople/web/config';
import { webPlatform } from '@busypeople/web/web-platform';

import type { Logger } from 'tslog';

// Apart from the members' app in the same browser: its session, language
// and theme are neither read nor changed here.
const storer = LocalStorage.isSupported()
    ? new PrefixedStorage(new LocalStorage(), 'guest:', () =>
          Object.keys(localStorage),
      )
    : undefined;

keepCallSetupApart('guest:');

/**
 * The pages for people outside the workspace (`/guest/*`), opened from a
 * mail: an app of its own, which never loads a member's session.
 */
export function GuestRoot({ logger }: { logger: Logger<unknown> }) {
    const [router] = React.useState(() =>
        createBrowserRouter([
            {
                children: [
                    {
                        children: [
                            { element: <GuestEventPage />, path: 'event' },
                            { element: <GuestCallPage />, path: 'call' },
                            { element: <InvalidLink />, path: '*' },
                        ],
                        // Each screen is a card of its own.
                        element: (
                            <SingleLayoutRoute
                                contentClassName={cn('bg-transparent')}
                            />
                        ),
                        path: '/guest',
                    },
                    {
                        children: [{ element: <GuestPagePage />, index: true }],
                        // A text to read: wider than a form, from the top,
                        // on a plain color.
                        element: (
                            <SingleLayoutRoute
                                contentClassName={cn(
                                    'bg-transparent',
                                    'has-data-[slot=guest-page]:self-start',
                                    'md:max-w-7xl',
                                    'md:px-8',
                                    'md:py-8',
                                )}
                                plain
                            />
                        ),
                        path: '/guest/page',
                    },
                ],
                errorElement: <RouteError />,
            },
        ]),
    );
    return (
        <PlatformProvider platform={webPlatform()}>
            <LoggerProvider logger={logger}>
                <StorageProvider storer={storer}>
                    <I18NProvider>
                        <ThemeProvider>
                            <GuestsProvider
                                client={webClientHeader(webPlatform().version)}
                                serverURL={webConfig().apiURL}
                            >
                                <RouterProvider router={router} />
                            </GuestsProvider>
                        </ThemeProvider>
                    </I18NProvider>
                </StorageProvider>
            </LoggerProvider>
        </PlatformProvider>
    );
}
