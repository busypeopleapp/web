import type {
    AppStateEvent,
    IAppState,
} from '@busypeople/ui/hooks/transport/context';

/** The events after which the app may have been away (see `onAppBack`). */
const BACK_EVENTS = ['visible', 'resume', 'restore', 'online'] as const;

/** What the app came back with (see `onAppBack`). */
export type AppBackEvent = (typeof BACK_EVENTS)[number];

/**
 * Calls `callback` whenever the app comes back: shown again (`visible`),
 * resumed after being frozen (`resume`), restored from the back/forward
 * cache (`restore`) or back online (`online`). Connections and requests
 * made before may be dead by then. Returns a function that stops
 * listening.
 *
 * @param source - Where the app hears it (see `useAppState`).
 * @param callback - Called with the event that brought the app back.
 */
export function onAppBack(
    source: IAppState,
    callback: (event: AppBackEvent) => void,
): () => void {
    const stops = BACK_EVENTS.map((event) =>
        source.on(event, () => callback(event)),
    );
    return () => {
        for (const stop of stops) stop();
    };
}

/** Whether the page has the DOM's events (not React Native). */
export function hasDOMEvents(): boolean {
    return (
        typeof window !== 'undefined' &&
        typeof window.addEventListener === 'function' &&
        typeof document !== 'undefined' &&
        typeof document.addEventListener === 'function'
    );
}

/** Listens to `type` on `target`; returns the function that stops. */
function listen<T extends Event>(
    target: Document | Window,
    type: string,
    listener: (event: T) => void,
    options?: AddEventListenerOptions,
): () => void {
    const handler = listener as EventListener;
    target.addEventListener(type, handler, options);
    return () => target.removeEventListener(type, handler);
}

/** The page's inputs that make `activity`. */
const INPUTS = [
    'keydown',
    'pointerdown',
    'pointermove',
    'touchstart',
    'wheel',
] as const;

/** At most one `activity` per listener in this time, in ms. */
const ACTIVITY_THROTTLE = 1_000;

/** One function that stops each of `stops`. */
function all(...stops: (() => void)[]): () => void {
    return () => {
        for (const stop of stops) stop();
    };
}

/** The page's events behind each `AppStateEvent`. */
function listenToPage(event: AppStateEvent, listener: () => void) {
    switch (event) {
        case 'visible':
        case 'hidden':
            return listen(document, 'visibilitychange', () => {
                if (document.visibilityState === event) listener();
            });
        case 'focus':
            return listen(window, 'focus', listener);
        case 'resume':
            return listen(document, 'resume', listener);
        case 'restore':
            // A first load shows the page too: only a restore is a return.
            return listen<PageTransitionEvent>(window, 'pageshow', (e) => {
                if (e.persisted) listener();
            });
        case 'online':
            return listen(window, 'online', listener);
        case 'activity': {
            // A moving pointer fires many times a second.
            let last = -Infinity;
            const throttled = () => {
                const now = Date.now();
                if (now - last < ACTIVITY_THROTTLE) return;
                last = now;
                listener();
            };
            return all(
                ...INPUTS.map((type) =>
                    listen(window, type, throttled, { passive: true }),
                ),
            );
        }
        case 'leave':
            return listen(window, 'pagehide', listener);
    }
}

/**
 * The page's own app state: its `visibilitychange`, `focus`, `resume`,
 * `pageshow`, `online`, `pagehide` events, and its inputs (`keydown`,
 * `pointerdown`, `pointermove`, `touchstart`, `wheel`) as `activity`, at
 * most once a second.
 * Without the DOM's events, it hears nothing and says the app is shown and
 * focused.
 */
export const pageAppState: IAppState = {
    focused: () =>
        typeof document === 'undefined' ||
        typeof document.hasFocus !== 'function' ||
        document.hasFocus(),
    on: (event, listener) =>
        hasDOMEvents() ? listenToPage(event, listener) : () => undefined,
    visible: () =>
        typeof document === 'undefined' ||
        document.visibilityState !== 'hidden',
};

/**
 * An app state driven by hand: the platform (or a test) says what happens
 * with `emit`, and whether the app is shown and focused with `set`. React
 * Native's, for example, from `AppState`: `active` emits `visible` and
 * `focus`, `background` emits `hidden`; and `online` from the network.
 *
 * @param state - Whether the app is shown and focused at first (both by
 * default).
 */
export function createAppState(
    state: { focused?: boolean; visible?: boolean } = {},
): IAppState & {
    /** Calls the listeners of `event`. */
    emit(event: AppStateEvent): void;
    /** Says whether the app is shown, and focused, from now on. */
    set(next: { focused?: boolean; visible?: boolean }): void;
} {
    let visible = state.visible ?? true;
    let focused = state.focused ?? visible;
    const listeners = new Map<AppStateEvent, Set<() => void>>();
    return {
        emit(event) {
            for (const listener of [...(listeners.get(event) ?? [])]) {
                listener();
            }
        },
        focused: () => focused,
        on(event, listener) {
            let set = listeners.get(event);
            if (!set) listeners.set(event, (set = new Set()));
            set.add(listener);
            return () => void set.delete(listener);
        },
        set(next) {
            if (next.visible !== undefined) visible = next.visible;
            // Hidden is no longer focused, unless said otherwise.
            if (next.focused !== undefined) focused = next.focused;
            else if (next.visible === false) focused = false;
        },
        visible: () => visible,
    };
}
