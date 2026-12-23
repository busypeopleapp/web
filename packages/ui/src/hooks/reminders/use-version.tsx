import { useEffect, useState } from 'react';

import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * A number that grows each time the server says the user's reminders
 * changed in the workspace (set, sent, done or not, turned off, cancelled,
 * dropped with their date), or that changes were missed: put it in a query's dependencies to read them
 * again.
 */
export default function useRemindersVersion(): number {
    const { subscribe } = useRealtime();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const [version, setVersion] = useState(0);
    useEffect(() => {
        if (!workspaceId) return;
        return subscribe((frame) => {
            const event = frame.data as undefined | { type?: string };
            if (
                frame.type === 'document.event' &&
                frame.workspace === workspaceId &&
                event?.type === 'reminders.changed'
            ) {
                setVersion((v) => v + 1);
            }
        });
    }, [subscribe, workspaceId]);
    useMissedChanges(() => setVersion((v) => v + 1));
    return version;
}
