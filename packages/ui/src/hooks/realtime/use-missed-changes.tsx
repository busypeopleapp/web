import React from 'react';

import useRealtime from '@busypeople/ui/hooks/realtime/use';

/**
 * Calls `reload` when live changes were missed for good: away for too
 * long, or a server that can't send them again. For what follows only
 * frames of stored changes, which come again by themselves after a shorter
 * cut. The latest `reload` is called; it need not be stable.
 */
export default function useMissedChanges(reload: () => void) {
    const { onConnected } = useRealtime();
    const latest = React.useRef(reload);
    React.useEffect(() => {
        latest.current = reload;
    });
    React.useEffect(
        () =>
            onConnected(({ missed }) => {
                if (missed) latest.current();
            }),
        [onConnected],
    );
}
