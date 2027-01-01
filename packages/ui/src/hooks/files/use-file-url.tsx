import React from 'react';

import { decryptFile } from '@busypeople/lib/e2ee/files';
import { thumbnailWidth } from '@busypeople/lib/files/thumbnails';
import type { FilesApi } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Object URLs of downloaded files, by workspace, file and size: a file
 * never changes once uploaded, so its URL stays valid for the session.
 */
const urls = new Map<string, Promise<string>>();

function cacheKey(workspace: string, id: string, width?: number): string {
    return `${workspace}|${id}|${width ?? 'content'}`;
}

/** A private chat's file: its key and real type, from its message. */
interface IEncrypted {
    key: string;
    mimeType: string;
}

function download(
    api: FilesApi,
    workspace: string,
    id: string,
    width?: number,
    encrypted?: IEncrypted,
): Promise<string> {
    const key = cacheKey(workspace, id, width);
    let url = urls.get(key);
    if (!url) {
        const blob = encrypted
            ? // Encrypted bytes, decrypted here (no thumbnails of them).
              api
                  .filesIdContentGet(workspace, id, {
                      responseType: 'arraybuffer',
                  })
                  .then(
                      (res) =>
                          new Blob(
                              [
                                  decryptFile(
                                      new Uint8Array(
                                          res.data as unknown as ArrayBuffer,
                                      ),
                                      encrypted.key,
                                  ),
                              ],
                              { type: encrypted.mimeType },
                          ),
                  )
            : width
              ? api
                    .filesIdVariantsKindWidthGet(
                        workspace,
                        id,
                        'thumbnail',
                        width,
                        {
                            responseType: 'blob',
                        },
                    )
                    .then((res) => res.data as Blob)
                    // No thumbnail (yet): the file itself.
                    .catch(() => download(api, workspace, id).then(fetchBlob))
              : api
                    .filesIdContentGet(workspace, id, { responseType: 'blob' })
                    .then((res) => res.data as Blob);
        url = blob.then((b) => URL.createObjectURL(b));
        url.catch(() => urls.delete(key));
        urls.set(key, url);
    }
    return url;
}

// The blob behind an object URL of this page.
function fetchBlob(url: string): Promise<Blob> {
    return fetch(url).then((res) => res.blob());
}

/**
 * Shows a file just uploaded without downloading it back: its content (and
 * its thumbnails) from the local copy.
 */
export function primeFileURL(workspace: string, id: string, blob: Blob) {
    const key = cacheKey(workspace, id);
    if (!urls.has(key)) {
        urls.set(key, Promise.resolve(URL.createObjectURL(blob)));
    }
}

/**
 * A URL to show or play a file of the current workspace, its content read
 * with the user's session: the file itself, or a thumbnail for showing it
 * `width` pixels wide, among the widths the server makes (the file itself
 * when none fits, or the image, `sourceWidth` wide, is no wider). `null`
 * until downloaded; `error` when it can't be, and `retry` to try again. A
 * private chat's file
 * (`encrypted`) is decrypted with its key, whatever the width.
 */
export default function useFileURL(
    id: null | string,
    width?: number,
    encrypted?: IEncrypted,
    sourceWidth?: null | number,
): { error: boolean; retry: () => void; url: null | string } {
    const { files: api } = useAPI();
    const settings = usePublicSettings();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const [state, setState] = React.useState<{
        error: boolean;
        key: null | string;
        url: null | string;
    }>({ error: false, key: null, url: null });
    const [attempt, setAttempt] = React.useState(0);
    const retry = React.useCallback(() => {
        setState({ error: false, key: null, url: null });
        setAttempt((n) => n + 1);
    }, []);
    // A thumbnail the server has, from its settings once read.
    const size =
        encrypted || !width
            ? undefined
            : thumbnailWidth(
                  width,
                  {
                      enabled: settings.get('files.thumbnails_enabled'),
                      widths: settings.get('files.thumbnail_widths'),
                  },
                  sourceWidth,
              );
    const waiting = !!width && !encrypted && !settings.ready;
    const key = id && workspaceId ? cacheKey(workspaceId, id, size) : null;
    const secret = encrypted?.key;
    const secretType = encrypted?.mimeType;

    React.useEffect(() => {
        if (!id || !workspaceId || !key || waiting) return;
        let cancelled = false;
        download(
            api,
            workspaceId,
            id,
            size,
            secret ? { key: secret, mimeType: secretType ?? '' } : undefined,
        )
            .then((url) => {
                if (!cancelled) setState({ error: false, key, url });
            })
            .catch(() => {
                if (!cancelled) setState({ error: true, key, url: null });
            });
        return () => {
            cancelled = true;
        };
    }, [
        api,
        /* effect dep */ attempt,
        id,
        key,
        secret,
        secretType,
        size,
        waiting,
        workspaceId,
    ]);

    // A result of another file is ignored.
    return state.key === key
        ? { error: state.error, retry, url: state.url }
        : { error: false, retry, url: null };
}
