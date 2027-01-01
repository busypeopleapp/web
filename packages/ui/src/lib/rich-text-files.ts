import { useCallback, useEffect, useMemo, useState } from 'react';

import { formatBytes } from '@busypeople/lib/numbers/format';
import type { FilesFileOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Attribute carrying the identifier of the file an `image` / `attachment`
 * node embeds. The server validates it and stamps the file's metadata into
 * the node's other attributes when a document version is saved.
 */
const FILE_ATTR = 'busypeople.file';

/**
 * Media types the server accepts as inline images. Anything else, or an
 * image whose dimensions the server could not read, becomes an attachment.
 */
const INLINE_IMAGE_TYPES = new Set([
    'image/avif',
    'image/gif',
    'image/jpeg',
    'image/png',
    'image/webp',
]);

/**
 * A file that finished uploading and can be embedded in a document.
 */
interface IRichTextEditorUploadedFile {
    height?: number | null;
    id: string;
    mimeType: string;
    name: string;
    size: number;
    width?: number | null;
}

/**
 * File storage used by the editor to upload dropped or pasted files and to
 * read back the content of the files a document embeds.
 */
interface IRichTextEditorFiles {
    /**
     * Downloads the content of a file.
     */
    download: (id: string) => Promise<Blob>;
    /**
     * Uploads a file and resolves once its content is stored.
     *
     * @param file - The file to upload.
     * @param onProgress - Called with the uploaded ratio, from 0 to 1.
     */
    upload: (
        file: File,
        onProgress: (ratio: number) => void,
    ) => Promise<IRichTextEditorUploadedFile>;
}

/**
 * Error thrown by an {@link IRichTextEditorFiles} adapter whose message is
 * meant to be shown to the user as is.
 */
class RichTextEditorUploadError extends Error {}

function toUploadedFile(file: FilesFileOutput): IRichTextEditorUploadedFile {
    return {
        height: file.height,
        id: file.id,
        mimeType: file.mime_type,
        name: file.name,
        size: file.size,
        width: file.width,
    };
}

/**
 * Returns the {@link IRichTextEditorFiles} adapter storing files in the
 * current workspace, or `null` when no workspace is selected.
 */
const useWorkspaceFiles = (): IRichTextEditorFiles | null => {
    const { __ } = useI18N();
    const { files } = useAPI();
    const { workspace } = useWorkspace();
    const settings = usePublicSettings();
    const maxSize = Number(settings.get('files.max_upload_size') ?? 0);

    return useMemo(() => {
        if (!workspace) return null;
        const workspaceId = workspace.id;

        return {
            download: async (id) => {
                const res = await files.filesIdContentGet(workspaceId, id, {
                    responseType: 'blob',
                });
                return res.data;
            },
            upload: async (file, onProgress) => {
                if (maxSize > 0 && file.size > maxSize) {
                    throw new RichTextEditorUploadError(
                        __(
                            'The file exceeds the maximum upload size of %s.',
                            formatBytes(maxSize),
                        ),
                    );
                }
                const mimeType = file.type || 'application/octet-stream';
                const registered = await files.filesPost(workspaceId, {
                    mime_type: mimeType,
                    name: file.name,
                    size: file.size,
                });
                const stored = await files.filesIdContentPut(
                    workspaceId,
                    registered.data.id,
                    {
                        data: file,
                        headers: { 'Content-Type': mimeType },
                        onUploadProgress: (event) => {
                            if (event.total) {
                                onProgress(event.loaded / event.total);
                            }
                        },
                    },
                );
                return toUploadedFile(stored.data);
            },
        };
    }, [__, files, maxSize, workspace]);
};

/**
 * Object URLs of downloaded file contents, by file id. A file's content
 * never changes once uploaded, so an URL stays valid for the whole session.
 */
const contentURLs = new Map<string, Promise<string>>();

function getContentURL(files: IRichTextEditorFiles, id: string) {
    let url = contentURLs.get(id);
    if (!url) {
        url = files.download(id).then((blob) => URL.createObjectURL(blob));
        url.catch(() => contentURLs.delete(id));
        contentURLs.set(id, url);
    }
    return url;
}

/**
 * Seeds the content cache with a file that was just uploaded, so it is
 * displayed without being downloaded back.
 */
function primeContentURL(id: string, blob: Blob) {
    if (!contentURLs.has(id)) {
        contentURLs.set(id, Promise.resolve(URL.createObjectURL(blob)));
    }
}

const useContentURL = (
    files: IRichTextEditorFiles | null,
    id: string | null,
) => {
    const [state, setState] = useState<{
        error: boolean;
        id: string | null;
        url: string | null;
    }>({ error: false, id: null, url: null });
    const [attempt, setAttempt] = useState(0);
    const retry = useCallback(() => {
        setState({ error: false, id: null, url: null });
        setAttempt((n) => n + 1);
    }, []);

    useEffect(() => {
        if (!files || !id) return;
        let cancelled = false;
        getContentURL(files, id)
            .then((url) => {
                if (!cancelled) setState({ error: false, id, url });
            })
            .catch(() => {
                if (!cancelled) setState({ error: true, id, url: null });
            });
        return () => {
            cancelled = true;
        };
    }, [/* effect dep */ attempt, files, id]);

    // Ignore a result that belongs to a previous file id.
    return state.id === id
        ? { ...state, retry }
        : { error: false, id, retry, url: null };
};

interface IFileNodeOptions {
    /**
     * Returns the adapter used to read file contents.
     */
    getFiles: () => IRichTextEditorFiles | null;
}

const fileIdAttribute = {
    default: null,
    parseHTML: (element: HTMLElement) =>
        element.getAttribute('data-busypeople-file'),
    renderHTML: (attributes: Record<string, unknown>) => {
        const id = attributes[FILE_ATTR];
        return typeof id === 'string' ? { 'data-busypeople-file': id } : {};
    },
};

const numberAttribute = (name: string) => ({
    default: null,
    parseHTML: (element: HTMLElement) => {
        const value = Number(element.getAttribute(name));
        return Number.isFinite(value) && value > 0 ? value : null;
    },
});

export {
    FILE_ATTR,
    fileIdAttribute,
    type IFileNodeOptions,
    INLINE_IMAGE_TYPES,
    type IRichTextEditorFiles,
    type IRichTextEditorUploadedFile,
    numberAttribute,
    primeContentURL,
    RichTextEditorUploadError,
    useContentURL,
    useWorkspaceFiles,
};
