/**
 * The BusyPeople apps (desktop, mobile) register `busypeople://`: they
 * sign in through `/app/authorize` with `busypeople://auth/callback`,
 * and open a page of a workspace given to `busypeople://open`, its
 * address in `url`. A page can't tell whether one is installed: the
 * browser remembers it, in a cookie of the app domain (every
 * workspace's subdomain reads it), once an app signed in through it.
 */

/** The apps' scheme. */
const APP_SCHEME = 'busypeople:';

/** The cookie: whether the app is installed here, and what to do. */
export const APP_LINKS_COOKIE = 'busypeople_app';

/**
 * What to do with a workspace's page opened from outside, the app being
 * installed: offer to open it there (`ask`), or open it there (`always`).
 */
export type AppLinksMode = 'always' | 'ask';

/** As long as browsers keep a cookie (400 days, in seconds). */
const MAX_AGE = 400 * 24 * 60 * 60;

/**
 * The address that opens a page in the app.
 *
 * @param pageURL - The page's full address, as the browser has it.
 */
export function openInAppURL(pageURL: string): string {
    return `busypeople://open?url=${encodeURIComponent(pageURL)}`;
}

/**
 * Whether an address is the app's (a sign-in handed to it).
 *
 * @param url - The address.
 */
export function isAppURL(url: string): boolean {
    return url.toLowerCase().startsWith(APP_SCHEME);
}

/**
 * What the cookies say: the mode, or null when the app isn't known here.
 *
 * @param cookies - The page's cookies (`document.cookie`).
 */
export function readAppLinks(cookies: string): AppLinksMode | null {
    for (const part of cookies.split(';')) {
        const [name, ...rest] = part.trim().split('=');
        if (name !== APP_LINKS_COOKIE) continue;
        const value = rest.join('=');
        return value === 'always' || value === 'ask' ? value : null;
    }
    return null;
}

/**
 * The cookie that keeps `mode` for every workspace of `appDomain`, or
 * forgets the app (null).
 *
 * @param appDomain - The app's domain.
 * @param mode - What to keep; null forgets.
 * @param secure - Sent over https only (the page is on https).
 */
export function appLinksCookie(
    appDomain: string,
    mode: AppLinksMode | null,
    secure: boolean,
): string {
    return [
        `${APP_LINKS_COOKIE}=${mode ?? ''}`,
        `Domain=${appDomain}`,
        'Path=/',
        `Max-Age=${mode ? MAX_AGE : 0}`,
        'SameSite=Lax',
        ...(secure ? ['Secure'] : []),
    ].join('; ');
}
