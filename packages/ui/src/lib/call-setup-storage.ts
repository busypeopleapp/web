import {
    CALL_SETUP_KEY,
    type ICallSetup,
    readCallSetup,
} from '@busypeople/lib/chats/call-setup';

let key = CALL_SETUP_KEY;

/**
 * Keeps the choices apart from those of another app of this browser (the
 * guests' pages, from the members'). Called once, before any is read.
 */
export function keepCallSetupApart(prefix: string) {
    key = `${prefix}${CALL_SETUP_KEY}`;
}

/**
 * The user's call choices on this device (`localStorage`), which a private
 * window or blocked site data may refuse: then the defaults, asked at each
 * call.
 */
export function loadCallSetup(): ICallSetup {
    try {
        return readCallSetup(localStorage.getItem(key));
    } catch {
        return readCallSetup(null);
    }
}

/** Told when the choices change, here or in another tab. */
const listeners = new Set<(setup: ICallSetup) => void>();

/** Keeps the user's call choices on this device, and says so. */
export function saveCallSetup(setup: ICallSetup) {
    try {
        localStorage.setItem(key, JSON.stringify(setup));
    } catch {
        // Asked again next time.
    }
    for (const listener of listeners) listener(setup);
}

/**
 * Calls the listener when the choices change (in this tab, or another's
 * through `storage` events). Returns the function that stops listening.
 */
export function onCallSetupChange(
    listener: (setup: ICallSetup) => void,
): () => void {
    listeners.add(listener);
    const fromOtherTab = (e: StorageEvent) => {
        if (e.key === key) listener(loadCallSetup());
    };
    window.addEventListener('storage', fromOtherTab);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', fromOtherTab);
    };
}
