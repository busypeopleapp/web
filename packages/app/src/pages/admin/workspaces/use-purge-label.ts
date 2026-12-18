import { purgeDate } from '@busypeople/app/pages/admin/workspaces/schema';
import type { WorkspacesWorkspaceOutput } from '@busypeople/server/client/api';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import { DateTime } from 'luxon';

/**
 * Says when a deleted workspace is purged ("Purged on 12 Jan 2027"), or
 * that it is due; null for a workspace in use.
 */
export default function usePurgeLabel(purgeDays: number) {
    const { __, locale } = useI18N();
    return (
        workspace: Pick<WorkspacesWorkspaceOutput, 'deleted_at'>,
    ): null | string => {
        const date = purgeDate(workspace, purgeDays);
        if (!date) return null;
        if (date <= DateTime.now()) return __('Purge due');
        return __(
            // @gettext: %s is a date
            'Purged on %s',
            date.setLocale(locale.luxonCode).toLocaleString(DateTime.DATE_MED),
        );
    };
}
