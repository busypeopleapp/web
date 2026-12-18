import { useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceErrorMessage,
    isRateLimitError,
    isServiceError,
} from '@busypeople/lib/error/service.error';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

/**
 * Asks for an export of the user's data from the open workspace, in any
 * state (locked too): said in a toast, then `onRequested`. Asked again
 * while one is pending, the server gives that one back.
 *
 * @param onRequested - Called once asked (to read the exports again).
 */
export function useRequestExport(onRequested?: () => void) {
    const { __ } = useI18N();
    const { exports: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [requesting, setRequesting] = useState(false);

    const request = async () => {
        if (!workspace) return;
        const logger = getLogger(
            '@busypeople/app/pages/common/exports/use-request-export',
        );
        setRequesting(true);
        try {
            await api.exportsPost(workspace.id);
            logger.info('data export asked', { workspace: workspace.id });
            toast.success(__('Your archive is being prepared'), {
                description: __(
                    'You’ll get an email and a notification when it’s ready. It will then be in My exports.',
                ),
            });
            onRequested?.();
        } catch (err) {
            logger.debug('failed to ask for a data export', describeError(err));
            toast.error(
                isRateLimitError(err)
                    ? __(
                          'Your data was exported less than an hour ago. You can ask again an hour after your last export.',
                      )
                    : isServiceError(err)
                      ? getServiceErrorMessage(err)
                      : __('Your export could not be asked for. Try again.'),
            );
        } finally {
            setRequesting(false);
        }
    };

    return { request, requesting };
}
