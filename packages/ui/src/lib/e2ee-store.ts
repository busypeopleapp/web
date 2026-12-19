import { indexedDbBackend } from '@busypeople/lib/e2ee/indexeddb';
import {
    type ISecretsBackend,
    SecretsStore,
} from '@busypeople/lib/e2ee/secrets';
import { connectVault, vaultURL } from '@busypeople/lib/e2ee/vault';

const backends = new Map<string, Promise<ISecretsBackend>>();

// One backend per app domain (or for this origin), opened once.
function backendFor(appDomain?: string): Promise<ISecretsBackend> {
    const key = appDomain ?? '';
    let backend = backends.get(key);
    if (!backend) {
        backend = (
            appDomain
                ? connectVault(vaultURL(appDomain, location))
                : indexedDbBackend()
        ).catch((err: unknown) => {
            backends.delete(key);
            throw err;
        });
        backends.set(key, backend);
    }
    return backend;
}

/**
 * This browser's store of end-to-end encryption secrets for a server
 * (`scope`). Within the app, kept by the key vault on the app domain, so
 * every workspace (a subdomain) of the browser is one device; elsewhere
 * (stories), in this origin's IndexedDB. Encrypted either way, with a key
 * the page can use but not read. With a `backend` of the platform's (the
 * desktop app's), kept there instead: neither the vault nor IndexedDB is
 * touched.
 */
export async function openSecretsStore(
    scope: string,
    appDomain?: string,
    backend?: ISecretsBackend,
): Promise<SecretsStore> {
    return new SecretsStore(backend ?? (await backendFor(appDomain)), scope);
}
