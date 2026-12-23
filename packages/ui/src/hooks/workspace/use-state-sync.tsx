import React from 'react';

import { parseWorkspaceState } from '@busypeople/lib/workspaces/state';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useAppState from '@busypeople/ui/hooks/transport/use-app-state';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** How often a locked workspace is read again without realtime, in ms. */
const LOCKED_POLL = 60_000;

/**
 * Keeps the open workspace's state current: applies the `workspace.state`
 * frames at once, and reads it again when some were missed for good. A locked workspace is also read again when the
 * page comes back into view and every minute: the only way out of the
 * locked page when the instance runs no realtime.
 */
export default function useWorkspaceStateSync() {
    const { subscribe } = useRealtime();
    const { refresh, setState, state, workspace } = useWorkspace();
    const { appState } = useAppState();
    const workspaceId = workspace?.id;

    React.useEffect(() => {
        if (!workspaceId) return;
        return subscribe((frame) => {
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
    }, [setState, subscribe, workspaceId]);

    useMissedChanges(() => {
        if (workspaceId) refresh?.();
    });

    React.useEffect(() => {
        if (state !== 'locked') return;
        const timer = setInterval(() => refresh?.(), LOCKED_POLL);
        const stopVisible = appState.on('visible', () => refresh?.());
        return () => {
            clearInterval(timer);
            stopVisible();
        };
    }, [appState, refresh, state]);
}
