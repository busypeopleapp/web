/**
 * The version running: the git tag it was released as, or `dev`. It comes
 * from the page that loaded this code (see vite.config.ts; absent in the unit
 * tests).
 */
export const APP_VERSION: string =
    document.querySelector<HTMLMetaElement>('meta[name="busypeople-version"]')
        ?.content || 'dev';
