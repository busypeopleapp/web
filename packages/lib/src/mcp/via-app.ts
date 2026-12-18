import { clientLogoURL } from '@busypeople/lib/oauth/logo';

/**
 * The AI app content came from (`via_app`, `created_via_app`,
 * `updated_via_app`, the same object in every output): the app a member
 * wrote it with, through MCP. The member stays the author; the app is how
 * they wrote it.
 */
export interface IViaApp {
    /** The app's OAuth client id; null once the app is gone. */
    id: null | string;
    /**
     * Its logo on the API (versioned), null when it has none or is gone.
     * In replayed chat events, possibly of an older version.
     */
    logo_uri: null | string;
    /** Its name when the content was written: kept after it leaves. */
    name: string;
}

/**
 * The address to load the app's logo from, or none (a generic AI icon is
 * shown then): its `logo_uri`, kept only on the API (see `clientLogoURL`).
 */
export function viaAppLogoURL(
    via: Pick<IViaApp, 'logo_uri'>,
    serverURL: string,
    size: 64 | 128 | 256 = 64,
): string | undefined {
    return clientLogoURL(via.logo_uri, serverURL, size);
}
