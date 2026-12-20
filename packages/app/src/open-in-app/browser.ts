import {
    type AppLinksMode,
    appLinksCookie,
    readAppLinks,
} from '@busypeople/app/open-in-app/app-links';

/** What this browser knows of the app (see `readAppLinks`). */
export function appLinks(): AppLinksMode | null {
    return typeof document === 'undefined'
        ? null
        : readAppLinks(document.cookie);
}

/**
 * Keeps `mode` for every workspace of `appDomain`, or forgets the app
 * (null).
 */
export function setAppLinks(appDomain: string, mode: AppLinksMode | null) {
    document.cookie = appLinksCookie(
        appDomain,
        mode,
        window.location.protocol === 'https:',
    );
}

/**
 * The app signed in through this browser: it is installed here. What was
 * chosen before (`always`) stays.
 */
export function rememberApp(appDomain: string) {
    if (!appLinks()) setAppLinks(appDomain, 'ask');
}
