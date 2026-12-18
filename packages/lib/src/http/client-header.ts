/**
 * The header telling the server what the client is, as `<kind>/<version>`
 * (`web/1.2.3`). The server reads it at sign-in, to name the session in
 * the user's sessions list.
 */
export const CLIENT_HEADER = 'x-busypeople-client';

/** A version the server keeps; it stores any other as unknown. */
const VERSION = /^[A-Za-z0-9._+-]{1,32}$/;

/**
 * The client header of the web app: `web/<version>`, without the `v` of
 * its git tag (`v1.2.3` gives `web/1.2.3`). A version the server would
 * not keep is left out: `web`.
 *
 * @param version - The version built (`v1.2.3`, `dev`).
 */
export function webClientHeader(version: string): string {
    const bare = version.trim().replace(/^v(?=\d)/, '');
    return VERSION.test(bare) ? `web/${bare}` : 'web';
}
