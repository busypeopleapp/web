import { createBrowserRouter } from 'react-router';

import type { AppRouter, IPlatform } from '@busypeople/app/platform/context';
import {
    adminOrigin,
    parseAppHost,
    workspaceOrigin,
} from '@busypeople/lib/domains/hosts';
import type { ILicence } from '@busypeople/lib/licences/types';
import { deviceNotificationsOn } from '@busypeople/lib/notifications/device';
import { webConfig } from '@busypeople/web/config';
import { APP_VERSION } from '@busypeople/web/version';

/** The router running: a notification's click navigates with it. */
let router: AppRouter | null = null;

/** The platform, once made. */
let platform: IPlatform | null = null;

/**
 * The browser: the page's subdomain names the workspace. Made once, after
 * `loadWebConfig()`.
 */
export function webPlatform(): IPlatform {
    platform ??= makeWebPlatform(webConfig().appDomain);
    return platform;
}

/** The licences of what the app ships, listed by the build. */
async function loadLicences(): Promise<ILicence[]> {
    const response = await fetch('/licences.json');
    if (!response.ok) throw new Error(`/licences.json: ${response.status}`);
    return (await response.json()) as ILicence[];
}

function makeWebPlatform(appDomain: string): IPlatform {
    return {
        appDomain: appDomain,
        host: parseAppHost(window.location.hostname, appDomain),
        instanceURL: (path = '/') =>
            `${adminOrigin(appDomain, window.location)}${path}`,
        kind: 'web',
        leave: (url) => window.location.replace(url),
        licences: loadLicences,
        // Only once the user turned them on in their preferences (which asks
        // the browser), and not off since.
        notify: ({ body, path, title }) => {
            if (!('Notification' in window)) return;
            if (!deviceNotificationsOn(Notification.permission, localStorage)) {
                return;
            }
            const notification = new Notification(title, { body });
            // A click brings the tab to the front, on its page.
            notification.onclick = () => {
                window.focus();
                notification.close();
                if (path) void router?.navigate(path);
            };
        },
        openExternal: (url) => window.location.assign(url),
        pageURL: (path) => `${window.location.origin}${path}`,
        reload: () => window.location.reload(),
        routing: {
            createRouter: (routes) => (router = createBrowserRouter(routes)),
            pathname: () => window.location.pathname,
            replacePath: (path) => window.history.replaceState(null, '', path),
        },
        setBadge: (count) => {
            if (!('setAppBadge' in navigator)) return;
            // Refused when the app isn't installed: nothing to show then.
            void navigator.setAppBadge(count).catch(() => {});
        },
        version: APP_VERSION,
        workspaceURL: (slug, path = '/') =>
            `${workspaceOrigin(slug, appDomain, window.location)}${path}`,
    };
}
