import * as React from 'react';

import { createObjectUrlCache } from '@busypeople/lib/files/object-url-cache';
import type { FilesApi } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Custom emoji images kept, those not shown dropped beyond it. */
const KEPT = 500;

/**
 * The files API of each workspace, for the downloads: several workspaces'
 * trees may share the page (the desktop app), each with its own session.
 */
const filesApis = new Map<string, FilesApi>();

/**
 * Custom emoji images' object URLs, by workspace and file, shared by every
 * emoji on screen. An emoji's image never changes: never read again while
 * kept.
 */
const cache = createObjectUrlCache({
    load: async (key) => {
        const [workspace, file] = key.split('|');
        const filesApi = filesApis.get(workspace);
        if (!filesApi) throw new Error('no files API yet');
        const res = await filesApi.filesIdContentGet(workspace, file, {
            responseType: 'blob',
        });
        return URL.createObjectURL(res.data as unknown as Blob);
    },
    max: KEPT,
});

/**
 * The URL of a custom emoji's image (its file, read with the user's
 * session): `null` while downloading; `failed` when it can't be.
 */
export default function useEmojiImageURL(file: null | string | undefined): {
    failed: boolean;
    url: null | string;
} {
    const { files } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    // Before the download's effect, which reads it.
    React.useEffect(() => {
        if (workspaceId) filesApis.set(workspaceId, files);
    }, [files, workspaceId]);
    const key = workspace && file ? `${workspace.id}|${file}` : null;
    const [loaded, setLoaded] = React.useState<{
        failed?: boolean;
        key: string;
        url?: string;
    } | null>(null);
    // Already downloaded: at once, without a render in between.
    const known = key ? cache.peek(key) : undefined;

    React.useEffect(() => {
        if (!key) return;
        let cancelled = false;
        cache
            .acquire(key)
            .then((url) => !cancelled && setLoaded({ key, url }))
            .catch(() => !cancelled && setLoaded({ failed: true, key }));
        return () => {
            cancelled = true;
            cache.release(key);
        };
    }, [key]);

    const mine = loaded && loaded.key === key ? loaded : null;
    return {
        failed: !known && !!mine?.failed,
        url: known ?? mine?.url ?? null,
    };
}
