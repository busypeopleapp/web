import { indexedDbBackend } from '@busypeople/lib/e2ee/indexeddb';
import { isAllowedOrigin, serveVault } from '@busypeople/lib/e2ee/vault';

/**
 * The key vault, on the app domain: keeps every workspace's end-to-end
 * encryption secrets for this browser in one place (this origin's
 * IndexedDB, encrypted), so a browser is one device whatever the
 * workspace. Answers only the workspaces (the app domain's subdomains),
 * never the instance's pages on `admin.`.
 */
void indexedDbBackend().then((backend) =>
    serveVault(window, backend, (origin) => isAllowedOrigin(origin, location)),
);
