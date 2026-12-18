/**
 * The version running: the git tag it was built from, or `dev` (see
 * vite.config.ts; absent in the unit tests).
 */
export const APP_VERSION: string =
    typeof __BUSYPEOPLE_VERSION__ === 'string' ? __BUSYPEOPLE_VERSION__ : 'dev';
