/**
 * The address to load an OAuth client's logo from, or none.
 *
 * The web app's Content-Security-Policy allows images from the API (and
 * `data:`) only, and the API serves clients' logos itself
 * (`/oauth/clients/{id}/logo`): kept are a URL on the API's origin, a path
 * on the API (made absolute), and an inline image. A logo elsewhere (the
 * URL a client registered) would be blocked, and would tell its host who
 * looks: none, the initial is shown instead.
 *
 * @param size - The largest side wanted, in pixels: asked of the API
 *   (`?size=`), which serves 256 when left out.
 */
export function clientLogoURL(
    logo: null | string | undefined,
    serverURL: string,
    size?: 64 | 128 | 256,
): string | undefined {
    if (!logo) return undefined;
    if (/^data:image\//i.test(logo)) return logo;
    const api = new URL(serverURL);
    let url: URL;
    try {
        url = new URL(
            logo,
            `${api.origin}${api.pathname.replace(/\/*$/, '/')}`,
        );
    } catch {
        return undefined;
    }
    if (url.origin !== api.origin) return undefined;
    if (size) url.searchParams.set('size', String(size));
    return url.href;
}
