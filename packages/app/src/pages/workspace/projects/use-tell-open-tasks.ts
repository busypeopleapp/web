import * as React from 'react';

import type { StatusesrestTaskStatusOutput } from '@busypeople/server/client/api';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import { toast } from 'sonner';

/**
 * After a status was set to complete its tasks: the ones already in it stay
 * as they are, so a toast tells how many are still open (`open_tasks`, only
 * in the answer to that change).
 */
export function useTellOpenTasks() {
    const { __n } = useI18N();
    return React.useCallback(
        (status: StatusesrestTaskStatusOutput) => {
            const open = status.open_tasks ?? 0;
            if (open === 0) return;
            toast(
                // @gettext: %1$d is a number of tasks, %2$s a status name
                __n(
                    '%1$d task already in "%2$s" stays open.',
                    '%1$d tasks already in "%2$s" stay open.',
                    open,
                    open,
                    status.name,
                ),
            );
        },
        [__n],
    );
}
