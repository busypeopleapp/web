import { useEffect, useState } from 'react';

import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** The versions shown, to grow without the server saying so. */
const shown = new Set<() => void>();

/**
 * Reads the user's reminders again wherever they are shown (lists, badge):
 * a change was refused as one of them is no longer available.
 */
export function rereadReminders() {
    shown.forEach((grow) => grow());
}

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
    useEffect(() => {
        const grow = () => setVersion((v) => v + 1);
        shown.add(grow);
        return () => void shown.delete(grow);
    }, []);
    useMissedChanges(() => setVersion((v) => v + 1));
    return version;
}
