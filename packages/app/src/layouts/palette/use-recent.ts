import { useCallback, useEffect } from 'react';

import {
    type IRecentItem,
    parseRecent,
    pushRecent,
} from '@busypeople/lib/palette/recent';
import useStorage from '@busypeople/ui/hooks/storage/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Where the list is kept: one per workspace, on this device. */
const recentKey = (workspaceId: string) => `palette.recent.${workspaceId}`;

/** Reads the places opened lately, most recent first. */
export function useReadRecent(): () => IRecentItem[] {
    const store = useStorage();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    return useCallback(
        () =>
            workspaceId ? parseRecent(store.get(recentKey(workspaceId))) : [],
        [store, workspaceId],
    );
}

/**
 * Remembers `item` as opened, for the palette to offer it again; null:
 * nothing yet (still loading). Its fields are compared, not the object.
 */
export function useRecordRecent(item: IRecentItem | null): void {
    const store = useStorage();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const { href, id, kind, label, meta } = item ?? {};
    useEffect(() => {
        if (!workspaceId || !href || !id || !kind || !label) return;
        const key = recentKey(workspaceId);
        store.set(
            key,
            pushRecent(parseRecent(store.get(key)), {
                href,
                id,
                kind,
                label,
                ...(meta ? { meta } : {}),
            }),
            null,
        );
    }, [href, id, kind, label, meta, store, workspaceId]);
}
