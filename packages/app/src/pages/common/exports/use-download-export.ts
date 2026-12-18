import { useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceErrorMessage,
    isNoStorageError,
    isServiceError,
    readBlobError,
} from '@busypeople/lib/error/service.error';
import type { DataExport } from '@busypeople/lib/exports/exports';
import { attachmentFileName, saveBlob } from '@busypeople/lib/http/attachment';
import { WITHOUT_WORKSPACE } from '@busypeople/lib/http/workspace-gone';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';

import { toast } from 'sonner';

/**
 * Downloads a ready export with the session's credentials, and saves it
 * under the server's file name. Refused (someone else's, expired, the
 * storage unavailable): the server's message, in a toast.
 */
export function useDownloadExport() {
    const { __ } = useI18N();
    const { exports: api } = useAPI();
    const { getLogger } = useLogger();
    // The export being downloaded.
    const [downloading, setDownloading] = useState<null | string>(null);

    const download = async (e: DataExport) => {
        const logger = getLogger(
            '@busypeople/app/pages/common/exports/use-download-export',
        );
        setDownloading(e.id);
        try {
            const res = await api.exportsExportIdContentGet(e.id, {
                ...WITHOUT_WORKSPACE,
                responseType: 'blob',
            });
            saveBlob(
                res.data as unknown as Blob,
                attachmentFileName(
                    (res.headers as Record<string, string | undefined>)[
                        'content-disposition'
                    ],
                    'busypeople-export.zip',
                ),
            );
        } catch (err) {
            const error = await readBlobError(err);
            logger.debug('failed to download an export', describeError(error));
            // 404: expired meanwhile, the server says why.
            toast.error(
                isNoStorageError(error)
                    ? __(
                          'Archives can’t be downloaded right now. Try again in a few minutes.',
                      )
                    : isServiceError(error)
                      ? getServiceErrorMessage(error)
                      : __('The archive could not be downloaded. Try again.'),
            );
        } finally {
            setDownloading(null);
        }
    };

    return { download, downloading };
}
