import { useEffect, useState } from 'react';

import { anyPending, type DataExport } from '@busypeople/lib/exports/exports';
import { WITHOUT_WORKSPACE } from '@busypeople/lib/http/workspace-gone';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';

/** How often the list is read again while an export is being built. */
const POLL_MS = 10_000;

/**
 * The user's exports not expired yet, latest first: account-wide, so read
 * without the workspace (they work in a locked workspace too, and after
 * leaving one). Read again every few seconds while one is being built.
 */
export function useExports() {
    const { exports: api } = useAPI();
    const [round, setRound] = useState(0);
    const query = useAPIQuery(
        () => api.exportsGet(WITHOUT_WORKSPACE),
        [api, /* effect dep */ round],
        '@busypeople/app/pages/common/exports/use-exports',
    );
    const list: DataExport[] = query.data?.list ?? [];
    const pending = anyPending(list);

    useEffect(() => {
        if (!pending) return;
        const timer = setTimeout(() => setRound((r) => r + 1), POLL_MS);
        return () => clearTimeout(timer);
    }, [pending, /* effect dep */ round]);

    return {
        error: query.error,
        exports: list,
        loading: query.loading && !query.data,
        reload: () => setRound((r) => r + 1),
    };
}
