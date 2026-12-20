import React from 'react';

import useAppState from '@busypeople/ui/hooks/transport/use-app-state';

/**
 * Calls `callback` each time the user comes back to the app (its window
 * gets the focus, or is shown again), while `enabled`: to read again what
 * may have changed meanwhile, elsewhere (in the system browser…).
 */
export default function useWhenBack(enabled: boolean, callback: () => void) {
    const { appState } = useAppState();
    const latest = React.useRef(callback);
    React.useEffect(() => {
        latest.current = callback;
    });
    React.useEffect(() => {
        if (!enabled) return;
        const back = () => latest.current();
        const offFocus = appState.on('focus', back);
        const offVisible = appState.on('visible', back);
        return () => {
            offFocus();
            offVisible();
        };
    }, [appState, enabled]);
}
