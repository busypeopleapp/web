import * as React from 'react';

import { createObjectUrlCache } from '@busypeople/lib/files/object-url-cache';
import { pictureRendition } from '@busypeople/lib/members/pictures';
import {
    type FilesApi,
    FilesIdVariantsKindWidthGetKindEnum,
} from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Pictures kept, those not shown dropped beyond it (oldest first). */
const KEPT = 300;

/**
 * The files API of each workspace, for the downloads: several workspaces'
 * trees may share the page (the desktop app), each with its own session.
 */
const filesApis = new Map<string, FilesApi>();

/**
 * Avatars' object URLs, by workspace, picture and rendition, shared by
 * every avatar on screen. A picture's bytes never change for an id: never
 * read again while kept.
 */
const cache = createObjectUrlCache({
    load: async (key) => {
        const [workspace, id, size] = key.split('|');
        const filesApi = filesApis.get(workspace);
        if (!filesApi) throw new Error('no files API yet');
        // The picture itself (512 px at most), or one of its renditions.
        const res =
            size === 'full'
                ? await filesApi.filesIdContentGet(workspace, id, {
                      responseType: 'blob',
                  })
                : await filesApi.filesIdVariantsKindWidthGet(
                      workspace,
                      id,
                      FilesIdVariantsKindWidthGetKindEnum.Avatar,
                      Number(size),
                      { responseType: 'blob' },
                  );
        return URL.createObjectURL(res.data as unknown as Blob);
    },
    max: KEPT,
});

/** The rendition a picture shown `size` px wide needs, or the picture. */
function renditionOf(size: 'full' | number): 'full' | number {
    return size === 'full'
        ? 'full'
        : pictureRendition(
              size,
              typeof window === 'undefined' ? 1 : window.devicePixelRatio,
          );
}

/**
 * The URL of a member's picture shown `size` px wide (its rendition picked
 * for the screen's pixel density), or the picture itself (`full`): `null`
 * while downloading or with no picture; `failed` when it can't be.
 */
export default function useAvatarURL(
    pictureId: null | string | undefined,
    size: 'full' | number,
): { failed: boolean; url: null | string } {
    const { files } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    // Before the download's effect, which reads it.
    React.useEffect(() => {
        if (workspaceId) filesApis.set(workspaceId, files);
    }, [files, workspaceId]);
    const rendition = renditionOf(size);
    const key =
        workspace && pictureId
            ? `${workspace.id}|${pictureId}|${rendition}`
            : null;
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

/** Whether a picture is already downloaded (shown without a transition). */
export function isAvatarCached(
    workspaceId: string | undefined,
    pictureId: string,
    size: 'full' | number,
): boolean {
    if (!workspaceId) return false;
    const rendition = renditionOf(size);
    return !!cache.peek(`${workspaceId}|${pictureId}|${rendition}`);
}
