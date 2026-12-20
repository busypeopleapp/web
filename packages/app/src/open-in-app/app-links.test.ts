import {
    APP_LINKS_COOKIE,
    appLinksCookie,
    isAppURL,
    openInAppURL,
    readAppLinks,
} from '@busypeople/app/open-in-app/app-links';

import { describe, expect, it } from 'vitest';

describe('openInAppURL', () => {
    it('gives the page whole, encoded', () => {
        expect(
            openInAppURL('https://acme.busypeople.eu/projects/web/tasks/12'),
        ).toBe(
            'busypeople://open?url=https%3A%2F%2Facme.busypeople.eu%2Fprojects%2Fweb%2Ftasks%2F12',
        );
    });

    it('keeps its query and hash inside the url', () => {
        const page =
            'https://acme.busypeople.eu/chats/c1?message=m1&thread=t 1#reply';
        const url = openInAppURL(page);
        expect(url).toBe(
            'busypeople://open?url=https%3A%2F%2Facme.busypeople.eu%2Fchats%2Fc1%3Fmessage%3Dm1%26thread%3Dt%201%23reply',
        );
        // One parameter, the page back as it was.
        const parsed = new URL(url);
        expect([...parsed.searchParams.keys()]).toEqual(['url']);
        expect(parsed.searchParams.get('url')).toBe(page);
        expect(parsed.hash).toBe('');
    });
});

describe('isAppURL', () => {
    it('knows the apps’ addresses', () => {
        expect(isAppURL('busypeople://auth/callback?code=c')).toBe(true);
        expect(isAppURL('BusyPeople://auth/callback')).toBe(true);
        expect(isAppURL('http://127.0.0.1:5000/callback')).toBe(false);
        expect(isAppURL('urn:ietf:wg:oauth:2.0:oob')).toBe(false);
    });
});

describe('readAppLinks', () => {
    it('reads the mode among the cookies', () => {
        expect(readAppLinks(`a=1; ${APP_LINKS_COOKIE}=always; b=2`)).toBe(
            'always',
        );
        expect(readAppLinks(`${APP_LINKS_COOKIE}=ask`)).toBe('ask');
    });

    it('knows nothing without it, or with another value', () => {
        expect(readAppLinks('')).toBeNull();
        expect(readAppLinks('a=1')).toBeNull();
        expect(readAppLinks(`${APP_LINKS_COOKIE}=`)).toBeNull();
        expect(readAppLinks(`${APP_LINKS_COOKIE}=never`)).toBeNull();
    });
});

describe('appLinksCookie', () => {
    it('is for every workspace, kept long, readable by the page', () => {
        expect(appLinksCookie('busypeople.eu', 'ask', true)).toBe(
            `${APP_LINKS_COOKIE}=ask; Domain=busypeople.eu; Path=/; Max-Age=34560000; SameSite=Lax; Secure`,
        );
    });

    it('forgets the app', () => {
        expect(appLinksCookie('busypeople.eu', null, false)).toBe(
            `${APP_LINKS_COOKIE}=; Domain=busypeople.eu; Path=/; Max-Age=0; SameSite=Lax`,
        );
    });
});
