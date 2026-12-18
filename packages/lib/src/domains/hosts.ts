/**
 * The subdomain of the app domain that serves the instance's own pages
 * (its admins' pages, everyone's account page). The server reserves it:
 * no workspace ever has this slug.
 */
const ADMIN_SUBDOMAIN = 'admin';

/**
 * What a host of the app serves:
 * - `bare`: the app domain itself, which only keeps the key vault and
 *   sends everything else to the instance's root redirect.
 * - `admin`: the instance's own pages (`admin.<app domain>`).
 * - `workspace`: the workspace whose slug is the subdomain.
 * - `foreign`: a host outside the app domain.
 */
export type AppHost =
    | { kind: 'admin' }
    | { kind: 'bare' }
    | { kind: 'foreign' }
    | { kind: 'workspace'; slug: string };

/** The page's protocol and port, which every address of the app shares. */
interface IPageLocation {
    port: string;
    protocol: string;
}

/**
 * What `hostname` serves (a hostname: no port), under `appDomain`. Case
 * and a trailing dot are ignored. Only the app domain's direct subdomains
 * are workspaces.
 *
 * @param hostname - The page's hostname (`location.hostname`).
 * @param appDomain - The app domain (`example.com`).
 */
export function parseAppHost(hostname: string, appDomain: string): AppHost {
    const host = normalize(hostname);
    const domain = normalize(appDomain);
    if (!domain) return { kind: 'foreign' };
    if (host === domain) return { kind: 'bare' };
    if (!host.endsWith(`.${domain}`)) return { kind: 'foreign' };
    const slug = host.slice(0, -(domain.length + 1));
    if (!slug || slug.includes('.')) return { kind: 'foreign' };
    if (slug === ADMIN_SUBDOMAIN) return { kind: 'admin' };
    return { kind: 'workspace', slug };
}

/**
 * The origin of the instance's own pages: `https://admin.<app domain>`,
 * on the page's protocol and port.
 *
 * @param appDomain - The app domain.
 * @param page - The page's location (its protocol and port).
 */
export function adminOrigin(appDomain: string, page: IPageLocation): string {
    return subdomainOrigin(ADMIN_SUBDOMAIN, appDomain, page);
}

/**
 * The origin of a workspace: `https://<slug>.<app domain>`, on the page's
 * protocol and port.
 *
 * @param slug - The workspace's slug.
 * @param appDomain - The app domain.
 * @param page - The page's location (its protocol and port).
 */
export function workspaceOrigin(
    slug: string,
    appDomain: string,
    page: IPageLocation,
): string {
    return subdomainOrigin(slug, appDomain, page);
}

/**
 * Where to send visitors of the bare app domain: the instance's root
 * redirect (the `common.root_redirect` public setting), when it is an
 * `http(s)` address that is not on the bare app domain itself (it would
 * send them back here, again and again). Null otherwise.
 *
 * @param value - The setting's value, if any.
 * @param appDomain - The app domain.
 */
export function rootRedirectTarget(
    value: null | string | undefined,
    appDomain: string,
): null | string {
    if (!value) return null;
    let url: URL;
    try {
        url = new URL(value.trim());
    } catch {
        return null;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (parseAppHost(url.hostname, appDomain).kind === 'bare') return null;
    return url.href;
}

function subdomainOrigin(
    subdomain: string,
    appDomain: string,
    page: IPageLocation,
): string {
    const port = page.port ? `:${page.port}` : '';
    return `${page.protocol}//${subdomain}.${normalize(appDomain)}${port}`;
}

function normalize(host: string): string {
    return host.trim().toLowerCase().replace(/\.$/, '');
}
