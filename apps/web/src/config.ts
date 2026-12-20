import {
    DISCOVERY_PATH,
    type IDiscovery,
    parseDiscovery,
} from '@busypeople/lib/domains/discovery';

/** The configuration, once loaded. */
let loaded: IDiscovery | null = null;

/**
 * Reads the app's configuration from this host's discovery document
 * (`/.well-known/busypeople.json`): where the API is, and the app domain.
 * Written where the app is deployed (see `docker/entrypoint.sh`), served
 * from the environment in development (see `vite.config.ts`). Called once,
 * before anything reads `webConfig()`.
 */
export async function loadWebConfig(): Promise<IDiscovery> {
    if (loaded) return loaded;
    const res = await fetch(DISCOVERY_PATH, { cache: 'no-cache' });
    if (!res.ok) {
        throw new Error(`${DISCOVERY_PATH} answered ${res.status}`);
    }
    const config = parseDiscovery(await res.json());
    if (!config) throw new Error(`${DISCOVERY_PATH} is invalid`);
    loaded = config;
    return config;
}

/** The configuration `loadWebConfig()` loaded. Throws before. */
export function webConfig(): IDiscovery {
    if (!loaded) throw new Error('webConfig() before loadWebConfig()');
    return loaded;
}
