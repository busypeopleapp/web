import * as React from 'react';

import {
    type IProjectGroupEvent,
    parseProjectGroupEvent,
} from '@busypeople/lib/projects/group-events';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Calls `onEvent` for each project group event of the workspace, heard
 * live. The latest `onEvent` is called; it need not be stable.
 */
export function useGroupEvents(onEvent: (event: IProjectGroupEvent) => void) {
    const { subscribe } = useRealtime();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const latest = React.useRef(onEvent);
    React.useEffect(() => {
        latest.current = onEvent;
    });
    React.useEffect(() => {
        if (!workspaceId) return;
        return subscribe((frame) => {
            const event = parseProjectGroupEvent(frame, workspaceId);
            if (event) latest.current(event);
        });
    }, [subscribe, workspaceId]);
}
