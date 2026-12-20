/**
 * Where every host of the app (the app domain, `admin.<app domain>`, each
 * workspace) says where its API is: written by the web image from its
 * environment, or answered by a proxy in front of several instances.
 */
export const DISCOVERY_PATH = '/.well-known/busypeople.json';

/** What a host of the app says about itself. */
export interface IDiscovery {
    /** The API's origin, without a trailing slash: `https://api.example.com`. */
    apiURL: string;
    /** The domain whose subdomains are the workspaces: `example.com`. */
    appDomain: string;
    /** The web app's version there, when it says it. */
    version?: string;
}

/**
 * An origin: a scheme, a host and maybe a port, then at most a slash
 * (`parseDiscovery` drops it).
 */
const originShape = /^https?:\/\/[A-Za-z0-9.-]+(:\d+)?\/?$/;
/** A domain of two labels or more. */
const domainShape = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

/**
 * Reads the discovery document (`DISCOVERY_PATH`): `api_url` and
 * `app_domain` are required, `version` is optional. Null when the body
 * isn't one.
 *
 * @param body - The document, parsed from JSON.
 */
export function parseDiscovery(body: unknown): IDiscovery | null {
    if (typeof body !== 'object' || body === null) return null;
    const {
        api_url: apiURL,
        app_domain: appDomain,
        version,
    } = body as Record<string, unknown>;
    if (typeof apiURL !== 'string' || !originShape.test(apiURL)) return null;
    if (typeof appDomain !== 'string' || !domainShape.test(appDomain)) {
        return null;
    }
    return {
        apiURL: apiURL.replace(/\/$/, ''),
        appDomain,
        ...(typeof version === 'string' && version ? { version } : {}),
    };
}
