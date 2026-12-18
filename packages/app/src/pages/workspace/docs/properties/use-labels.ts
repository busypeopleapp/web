import { useMemo, useState } from 'react';

import {
    changeCount,
    LABELS_CHANGE,
    useDocs,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * The workspace's page label categories, by priority, each with its values
 * by position; with `counts`, how many visible pages carry each value and
 * leave each category unset. Read again when someone changes them (live)
 * or after `reload`.
 */
export function useDocumentLabels({
    counts = false,
}: { counts?: boolean } = {}) {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { changes } = useDocs();
    const [round, setRound] = useState(0);
    const workspaceId = workspace?.id ?? '';
    const { data, error } = useAPIQuery(
        () => api.documentsLabelsGet(workspaceId, counts || undefined),
        [
            api,
            counts,
            workspaceId,
            /* effect dep */ round,
            /* effect dep */ changeCount(changes, [LABELS_CHANGE]),
        ],
        '@busypeople/app/pages/workspace/docs/properties/use-labels',
    );
    const categories = useMemo<ILabelCategoryValues[] | null>(
        () =>
            data
                ? data.list.map((c) => ({ ...c, values: c.values ?? [] }))
                : null,
        [data],
    );
    return { categories, error, reload: () => setRound((r) => r + 1) };
}
