import React from 'react';

import {
    type UploadFailure,
    uploadFailure,
} from '@busypeople/lib/chats/attachments';
import {
    ENCRYPTED_FILE,
    encryptFile,
    type IPrivateFile,
} from '@busypeople/lib/e2ee/files';
import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import { primeFileURL } from '@busypeople/ui/hooks/files/use-file-url';
import useLogger from '@busypeople/ui/hooks/logger/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** A file added to a message being written. */
export interface IUpload {
    /** Why it can't be attached; with `failed`. */
    failure?: 'too-many' | UploadFailure;
    /** Its id once registered. */
    fileId?: string;
    /** Tells uploads apart (file ids come later). */
    key: string;
    mimeType: string;
    name: string;
    /** Uploaded share, from 0 to 1. */
    /** In a private chat: what its message must carry (its key…). */
    private?: IPrivateFile;
    progress: number;
    size: number;
    status: 'failed' | 'ready' | 'uploading';
}

/** Result of {@link useUploads}. */
export interface IUseUploads {
    /** Adds files: each uploads at once, within the workspace's limits. */
    add: (files: File[]) => void;
    /** Uploads are still going. */
    busy: boolean;
    /** Forgets the files, once sent (they belong to the message now). */
    clear: () => void;
    /** Ids of the files ready to send, in the order they were added. */
    fileIds: string[];
    /** In a private chat, the same files as the message must carry them. */
    privateFiles: IPrivateFile[];
    /** Takes a file out: its upload stops, and it's deleted. */
    remove: (key: string) => void;
    /**
     * Uploads one file for the chat at once (a voice recording), outside
     * the list: its id, and in a private chat what its message must carry.
     * Rejects on failure.
     */
    uploadNow: (
        blob: Blob,
        name: string,
    ) => Promise<{ id: string; private?: IPrivateFile }>;
    uploads: IUpload[];
}

let uploads = 0;

// An image's size, for its message to show it at the right size before it
// is downloaded; nothing for other files.
async function imageSize(
    blob: Blob,
): Promise<{ height?: number; width?: number }> {
    if (!blob.type.startsWith('image/')) return {};
    try {
        const bitmap = await createImageBitmap(blob);
        const size = { height: bitmap.height, width: bitmap.width };
        bitmap.close();
        return size;
    } catch {
        return {};
    }
}

/**
 * The files added to a message being written in a chat: each one is
 * registered for the chat and uploaded as soon as added, with its progress;
 * past the workspace's count or size, or refused, it says why. Files taken
 * out, or left when the box goes away, are deleted.
 *
 * In a private chat (`encrypted`), each file is encrypted here with a key
 * of its own and registered under a name and type that tell nothing; its
 * real name, type, size, dimensions and key go in the message instead.
 */
export default function useUploads(
    chatId: string,
    { encrypted = false }: { encrypted?: boolean } = {},
): IUseUploads {
    const { files: api } = useAPI();
    const { workspace } = useWorkspace();
    const { chats: limits } = useWorkspaceSettings();
    const settings = usePublicSettings();
    const { getLogger } = useLogger();
    const maxSize = Number(settings.get('files.max_upload_size') ?? 0);
    const [list, setList] = React.useState<IUpload[]>([]);
    const listRef = React.useRef(list);
    React.useEffect(() => {
        listRef.current = list;
    }, [list]);
    const aborts = React.useRef(new Map<string, AbortController>());
    const workspaceId = workspace?.id;

    const change = (key: string, update: Partial<IUpload>) =>
        setList((all) =>
            all.map((u) => (u.key === key ? { ...u, ...update } : u)),
        );

    // Deletes a file registered but not sent (best effort).
    const discard = React.useCallback(
        (fileId: string) => {
            if (!workspaceId) return;
            api.filesIdDelete(workspaceId, fileId).catch((err: unknown) =>
                getLogger('@busypeople/ui/hooks/chats:uploads').debug(
                    'failed to delete an unsent file',
                    { fileId, ...describeError(err) },
                ),
            );
        },
        [api, getLogger, workspaceId],
    );

    // What is registered and uploaded: the file, or in a private chat its
    // encrypted bytes, with what the message must carry.
    const prepare = async (
        blob: Blob,
        name: string,
    ): Promise<{
        body: Blob;
        mimeType: string;
        name: string;
        seal?: (id: string) => IPrivateFile;
    }> => {
        const mimeType = blob.type || 'application/octet-stream';
        if (!encrypted) return { body: blob, mimeType, name };
        const { key, sealed } = encryptFile(
            new Uint8Array(await blob.arrayBuffer()),
        );
        const size = await imageSize(blob);
        return {
            body: new Blob([sealed]),
            mimeType: ENCRYPTED_FILE.mimeType,
            name: ENCRYPTED_FILE.name,
            seal: (id) => ({
                id,
                key,
                mimeType,
                name,
                size: blob.size,
                ...size,
            }),
        };
    };

    const upload = async (key: string, file: File) => {
        if (!workspaceId) return;
        const controller = new AbortController();
        aborts.current.set(key, controller);
        let fileId: string | undefined;
        try {
            const sent = await prepare(file, file.name);
            const registered = await api.filesPost(
                workspaceId,
                {
                    chat: chatId,
                    mime_type: sent.mimeType,
                    name: sent.name,
                    size: sent.body.size,
                },
                { signal: controller.signal },
            );
            fileId = registered.data.id;
            change(key, { fileId, private: sent.seal?.(fileId) });
            await api.filesIdContentPut(workspaceId, fileId, {
                data: sent.body,
                headers: { 'Content-Type': sent.mimeType },
                onUploadProgress: (event) => {
                    if (event.total) {
                        change(key, { progress: event.loaded / event.total });
                    }
                },
                signal: controller.signal,
            });
            primeFileURL(workspaceId, fileId, file);
            change(key, { progress: 1, status: 'ready' });
        } catch (err) {
            if (controller.signal.aborted) return;
            getLogger('@busypeople/ui/hooks/chats:uploads').debug(
                'failed to upload a file',
                { name: file.name, ...describeError(err) },
            );
            change(key, { failure: uploadFailure(err), status: 'failed' });
            if (fileId) discard(fileId);
        } finally {
            aborts.current.delete(key);
        }
    };

    const add = (files: File[]) => {
        const kept = listRef.current.filter((u) => u.status !== 'failed');
        let room = limits.messageMaxFiles - kept.length;
        const added: IUpload[] = [];
        for (const file of files) {
            const base = {
                key: `upload-${++uploads}`,
                mimeType: file.type || 'application/octet-stream',
                name: file.name,
                progress: 0,
                size: file.size,
            };
            if (room <= 0) {
                added.push({ ...base, failure: 'too-many', status: 'failed' });
            } else if (maxSize > 0 && file.size > maxSize) {
                added.push({ ...base, failure: 'too-large', status: 'failed' });
            } else {
                room--;
                added.push({ ...base, status: 'uploading' });
                void upload(base.key, file);
            }
        }
        setList((all) => [...all, ...added]);
    };

    const remove = (key: string) => {
        const item = listRef.current.find((u) => u.key === key);
        aborts.current.get(key)?.abort();
        if (item?.fileId) discard(item.fileId);
        setList((all) => all.filter((u) => u.key !== key));
    };

    const clear = () => {
        listRef.current = [];
        setList([]);
    };

    // Files left unsent when the box goes away (only then: the latest
    // delete, not a cleanup each time it changes).
    const discardRef = React.useRef(discard);
    React.useEffect(() => {
        discardRef.current = discard;
    }, [discard]);
    React.useEffect(() => {
        const controllers = aborts.current;
        return () => {
            for (const controller of controllers.values()) controller.abort();
            for (const item of listRef.current) {
                if (item.fileId) discardRef.current(item.fileId);
            }
        };
    }, []);

    const uploadNow = async (blob: Blob, name: string) => {
        if (!workspaceId) throw new Error('no workspace');
        const sent = await prepare(blob, name);
        const registered = await api.filesPost(workspaceId, {
            chat: chatId,
            mime_type: sent.mimeType,
            name: sent.name,
            size: sent.body.size,
        });
        const fileId = registered.data.id;
        try {
            await api.filesIdContentPut(workspaceId, fileId, {
                data: sent.body,
                headers: { 'Content-Type': sent.mimeType },
            });
        } catch (err) {
            discard(fileId);
            throw err;
        }
        primeFileURL(workspaceId, fileId, blob);
        return { id: fileId, private: sent.seal?.(fileId) };
    };

    return {
        add,
        busy: list.some((u) => u.status === 'uploading'),
        clear,
        fileIds: list
            .filter((u) => u.status === 'ready' && u.fileId)
            .map((u) => u.fileId!),
        privateFiles: list
            .filter((u) => u.status === 'ready' && u.private)
            .map((u) => u.private!),
        remove,
        uploadNow,
        uploads: list,
    };
}
