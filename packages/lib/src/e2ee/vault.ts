import { parseAppHost } from '@busypeople/lib/domains/hosts';
import type { ISecretsBackend } from '@busypeople/lib/e2ee/secrets';

/** Marks the vault's messages, apart from any other on the window. */
const TAG = 'busypeople-e2ee-vault';
/** How long a page waits for the vault to start. */
const READY_TIMEOUT_MS = 10_000;

type VaultCall =
    | { key: string; op: 'get' | 'remove' }
    | { key: string; op: 'put'; value: Uint8Array };

type VaultRequest = VaultCall & { id: number; tag: typeof TAG };

type VaultResponse =
    | { error: string; id: number; tag: typeof TAG }
    | { id: number; result?: Uint8Array; tag: typeof TAG };

/** Where the vault page is served, from the app domain. */
export function vaultURL(
    appDomain: string,
    page: { port: string; protocol: string },
): string {
    const port = page.port ? `:${page.port}` : '';
    return `${page.protocol}//${appDomain}${port}/e2ee-vault.html`;
}

/**
 * Whether a page may use the vault: a workspace (a direct subdomain of
 * the app domain), on the same protocol and port. Not the instance's pages
 * (`admin.<app domain>`), which hold no end-to-end encrypted content, nor
 * the app domain itself, which serves only the vault.
 */
export function isAllowedOrigin(
    origin: string,
    vault: { hostname: string; port: string; protocol: string },
): boolean {
    let url: URL;
    try {
        url = new URL(origin);
    } catch {
        return false;
    }
    return (
        url.protocol === vault.protocol &&
        url.port === vault.port &&
        parseAppHost(url.hostname, vault.hostname).kind === 'workspace'
    );
}

/**
 * The vault's side, on the app domain: answers the pages it allows with
 * its backend (which encrypts what it keeps). Returns the function that
 * stops it.
 */
export function serveVault(
    target: Window,
    backend: ISecretsBackend,
    allowed: (origin: string) => boolean,
): () => void {
    const onMessage = (event: MessageEvent) => {
        const request = event.data as VaultRequest | null;
        if (request?.tag !== TAG || !allowed(event.origin) || !event.source) {
            return;
        }
        const reply = (response: VaultResponse) =>
            (event.source as Window).postMessage(response, event.origin);
        const done =
            request.op === 'get'
                ? backend.get(request.key)
                : request.op === 'put'
                  ? backend.put(request.key, request.value)
                  : backend.remove(request.key);
        done.then(
            (result) =>
                reply({
                    id: request.id,
                    result: result ?? undefined,
                    tag: TAG,
                }),
            (err: unknown) =>
                reply({
                    error: err instanceof Error ? err.message : String(err),
                    id: request.id,
                    tag: TAG,
                }),
        );
    };
    target.addEventListener('message', onMessage);
    // Tells the page embedding it that it listens (nothing secret).
    target.parent?.postMessage({ ready: true, tag: TAG }, '*');
    return () => target.removeEventListener('message', onMessage);
}

/**
 * The page's side: a backend that goes through the vault, in a hidden
 * frame on the app domain, so every workspace of a browser shares one
 * device. Rejects when the vault doesn't start.
 */
export function connectVault(url: string): Promise<ISecretsBackend> {
    const origin = new URL(url).origin;
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.src = url;
    const pending = new Map<
        number,
        { reject: (e: Error) => void; resolve: (v?: Uint8Array) => void }
    >();
    let next = 0;

    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            window.removeEventListener('message', onMessage);
            frame.remove();
            reject(new Error('the key vault did not start'));
        }, READY_TIMEOUT_MS);

        const call = (request: VaultCall) =>
            new Promise<Uint8Array | undefined>((res, rej) => {
                const id = ++next;
                pending.set(id, { reject: rej, resolve: res });
                frame.contentWindow!.postMessage(
                    { ...request, id, tag: TAG },
                    origin,
                );
            });

        function onMessage(event: MessageEvent) {
            if (
                event.origin !== origin ||
                event.source !== frame.contentWindow
            ) {
                return;
            }
            const data = event.data as
                (VaultResponse & { ready?: boolean }) | null;
            if (data?.tag !== TAG) return;
            if (data.ready) {
                clearTimeout(timer);
                resolve({
                    get: (key) => call({ key, op: 'get' }),
                    put: (key, value) =>
                        call({ key, op: 'put', value }).then(() => undefined),
                    remove: (key) =>
                        call({ key, op: 'remove' }).then(() => undefined),
                });
                return;
            }
            const waiting = pending.get(data.id);
            if (!waiting) return;
            pending.delete(data.id);
            if ('error' in data) waiting.reject(new Error(data.error));
            else waiting.resolve(data.result);
        }

        window.addEventListener('message', onMessage);
        document.body.appendChild(frame);
    });
}
