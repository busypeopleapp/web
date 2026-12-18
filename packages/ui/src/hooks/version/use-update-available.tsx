import * as React from 'react';

import {
    DEV_VERSION,
    isUpdateAvailable,
    readDeployedVersion,
} from '@busypeople/lib/version/deployed';

/** How often the deployed version is read, while the page is open. */
const CHECK_INTERVAL_MS = 5 * 60_000;

/** The deployed version's file, never cached (see vite.config.ts). */
async function fetchVersionFile(): Promise<unknown> {
    const res = await fetch('/version.json', { cache: 'no-store' });
    if (!res.ok) return null;
    return res.json();
}

interface IUseUpdateAvailableOptions {
    /** Reads the deployed version's file (tests). */
    load?: () => Promise<unknown>;
}

/**
 * Whether another version of the app than the one running has been
 * deployed since the page was loaded: read at once, every few minutes,
 * when the page is shown again, and when a part of the app fails to load
 * (its files are gone with the old version). Stays true once it is: the
 * page must be loaded again. Never for a development build.
 */
export default function useUpdateAvailable(
    running: string,
    { load = fetchVersionFile }: IUseUpdateAvailableOptions = {},
): boolean {
    const [available, setAvailable] = React.useState(false);
    const latestLoad = React.useRef(load);
    React.useEffect(() => {
        latestLoad.current = load;
    });

    React.useEffect(() => {
        if (running === DEV_VERSION || available) return;
        let cancelled = false;
        const check = () => {
            latestLoad
                .current()
                .then((body) => {
                    if (
                        !cancelled &&
                        isUpdateAvailable(running, readDeployedVersion(body))
                    ) {
                        setAvailable(true);
                    }
                })
                // Offline, or the file unreadable: asked again later.
                .catch(() => undefined);
        };
        const onVisible = () => {
            if (document.visibilityState === 'visible') check();
        };
        check();
        const timer = setInterval(check, CHECK_INTERVAL_MS);
        document.addEventListener('visibilitychange', onVisible);
        // Vite's event when a lazy part of the app can't be loaded.
        window.addEventListener('vite:preloadError', check);
        return () => {
            cancelled = true;
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
            window.removeEventListener('vite:preloadError', check);
        };
    }, [available, running]);

    return available;
}
