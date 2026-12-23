import React from 'react';

/** How long the live changes of a burst are gathered, in ms. */
const BURST_MS = 300;

/**
 * Runs `callback` once for a burst of calls, `delay` ms after the first:
 * for a request sent on live changes, as many come at once after a cut.
 * The function returned is stable; the latest `callback` runs, and none
 * once unmounted.
 */
export default function useBurst(callback: () => void, delay = BURST_MS) {
    const latest = React.useRef(callback);
    React.useEffect(() => {
        latest.current = callback;
    });
    const timer = React.useRef<null | ReturnType<typeof setTimeout>>(null);
    React.useEffect(
        () => () => {
            if (timer.current) clearTimeout(timer.current);
            timer.current = null;
        },
        [],
    );
    return React.useCallback(() => {
        timer.current ??= setTimeout(() => {
            timer.current = null;
            latest.current();
        }, delay);
    }, [delay]);
}
