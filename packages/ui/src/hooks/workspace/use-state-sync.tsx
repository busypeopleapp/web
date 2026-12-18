import React from 'react';

import { parseWorkspaceState } from '@busypeople/lib/workspaces/state';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** How often a locked workspace is read again without realtime, in ms. */
const LOCKED_POLL = 60_000;

/**
 * Keeps the open workspace's state current: applies the `workspace.state`
 * frames at once, and reads it again after a reconnect (frames missed
 * meanwhile are lost). A locked workspace is also read again when the
 * page comes back into view and every minute: the only way out of the
 * locked page when the instance runs no realtime.
 */
export default function useWorkspaceStateSync() {
    const { onConnected, subscribe } = useRealtime();
    const { refresh, setState, state, workspace } = useWorkspace();
    const workspaceId = workspace?.id;

    React.useEffect(() => {
        if (!workspaceId) return;
        const stopFrames = subscribe((frame) => {
            if (
                frame.type === 'workspace.state' &&
                frame.workspace === workspaceId
            ) {
                setState?.(
                    parseWorkspaceState(
                        (frame.data as undefined | { state?: unknown })?.state,
                    ),
                );
            }
        });
        const stopConnected = onConnected(({ reconnected }) => {
            if (reconnected) refresh?.();
        });
        return () => {
            stopFrames();
            stopConnected();
        };
    }, [onConnected, refresh, setState, subscribe, workspaceId]);

    React.useEffect(() => {
        if (state !== 'locked') return;
        const onVisible = () => {
            if (document.visibilityState === 'visible') refresh?.();
        };
        const timer = window.setInterval(() => refresh?.(), LOCKED_POLL);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [refresh, state]);
}
