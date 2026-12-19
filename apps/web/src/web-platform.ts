import { createBrowserRouter } from 'react-router';

import type { AppRouter, IPlatform } from '@busypeople/app/platform/context';
import {
    adminOrigin,
    parseAppHost,
    workspaceOrigin,
} from '@busypeople/lib/domains/hosts';
import { deviceNotificationsOn } from '@busypeople/lib/notifications/device';
import { APP_VERSION } from '@busypeople/web/version';

const { APP_DOMAIN } = window.__BUSYPEOPLE_CONFIG__;

/** The router running: a notification's click navigates with it. */
let router: AppRouter | null = null;

/** The browser: the page's subdomain names the workspace. */
export const webPlatform: IPlatform = {
    appDomain: APP_DOMAIN,
    host: parseAppHost(window.location.hostname, APP_DOMAIN),
    instanceURL: (path = '/') =>
        `${adminOrigin(APP_DOMAIN, window.location)}${path}`,
    kind: 'web',
    leave: (url) => window.location.replace(url),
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
        `${workspaceOrigin(slug, APP_DOMAIN, window.location)}${path}`,
};
