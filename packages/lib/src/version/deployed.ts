/** The version of a build made outside a release: nothing to compare. */
export const DEV_VERSION = 'dev';

/**
 * The version `/version.json` names (`{"version": "v1.2.3"}`), or null
 * when it names none: an older deployment without the file, a proxy's
 * error page…
 */
export function readDeployedVersion(body: unknown): null | string {
    if (typeof body !== 'object' || body === null) return null;
    const version = (body as { version?: unknown }).version;
    return typeof version === 'string' && version !== '' ? version : null;
}

/**
 * Whether another version than the one running is deployed: newer, or
 * older after a rollback, the page must be loaded again either way. Never
 * for a development build, nor when the deployed version is unknown.
 */
export function isUpdateAvailable(
    running: string,
    deployed: null | string,
): boolean {
    return running !== DEV_VERSION && deployed !== null && deployed !== running;
}
