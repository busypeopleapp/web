import '@busypeople/app/styles.css';

import { createRoot } from 'react-dom/client';

import { AppRoot } from '@busypeople/app/app-root';
import { isGuestPath } from '@busypeople/lib/guests/link';
import { webClientHeader } from '@busypeople/lib/http/client-header';
import type { HTTPClient } from '@busypeople/lib/http/logged-axios';
import { getLogger } from '@busypeople/lib/logger/get';
import {
    installOAuthMock,
    OAUTH_MOCK_STORAGE_KEY,
} from '@busypeople/lib/mocks/oauth';
import { installViaAppMock } from '@busypeople/lib/mocks/via-app';
import { leaveBareDomain, onBareDomain } from '@busypeople/web/bare-domain';
import { loadWebConfig, webConfig } from '@busypeople/web/config';
import { webPlatform } from '@busypeople/web/web-platform';

import { Logger } from 'tslog';

// Debug in dev, info in production. Override from the devtools console with
// `localStorage['tslog:level'] = 'TRACE'`, then reload.
const logger = new Logger({
    // eslint-disable-next-line turbo/no-undeclared-env-vars -- Vite built-in set from the build mode, not an env var.
    minLevel: import.meta.env.DEV ? 'DEBUG' : 'INFO',
    persistLevel: true,
});

// Last resort: errors and rejections nothing else caught. Only the message
// and stack are logged: an axios error carries the bearer token in its config.
const describe = (value: unknown) =>
    value instanceof Error
        ? { message: value.message, name: value.name, stack: value.stack }
        : { value: String(value) };

window.addEventListener('error', (event) => {
    getLogger('@busypeople/web/main:onerror', logger).error('uncaught error', {
        ...describe(event.error ?? event.message),
        source: `${event.filename}:${event.lineno}:${event.colno}`,
    });
});
window.addEventListener('unhandledrejection', (event) => {
    getLogger('@busypeople/web/main:onunhandledrejection', logger).error(
        'unhandled promise rejection',
        describe(event.reason),
    );
});

// Development only: fakes the OAuth (MCP) endpoints and the marks of AI
// content (see `@busypeople/lib/mocks/oauth` and `.../via-app`).
// eslint-disable-next-line turbo/no-undeclared-env-vars -- Vite built-in set from the build mode, not an env var.
const oauthMock = import.meta.env.DEV
    ? localStorage.getItem(OAUTH_MOCK_STORAGE_KEY)
    : null;

// The configuration first (where the API is, the app domain): everything
// below needs it.
loadWebConfig().then(start, (err: unknown) =>
    getLogger('@busypeople/web/main:config', logger).error(
        'configuration unavailable',
        describe(err),
    ),
);

function start() {
    // The pages for people outside the workspace: their own app, without
    // the members' session. First: what follows may log the address, where
    // their link is.
    if (isGuestPath(window.location.pathname)) {
        void import('@busypeople/web/guest-root').then(({ GuestRoot }) =>
            createRoot(document.getElementById('root')!).render(
                <GuestRoot logger={logger} />,
            ),
        );
    } else if (onBareDomain()) {
        // The bare app domain serves no app any more: its visitors go
        // elsewhere.
        void leaveBareDomain(logger);
    } else {
        renderApp();
    }
}

function installMocks(http: HTTPClient) {
    installOAuthMock(http, {
        plan: oauthMock !== 'no-plan',
        storage: localStorage,
    });
    // After it: reads the plan from its mcp.enabled.
    installViaAppMock(http, { storage: localStorage });
}

function renderApp() {
    createRoot(document.getElementById('root')!).render(
        <AppRoot
            client={webClientHeader(webPlatform().version)}
            configureHTTP={oauthMock ? installMocks : undefined}
            logger={logger}
            platform={webPlatform()}
            serverURL={webConfig().apiURL}
        />,
    );
}
