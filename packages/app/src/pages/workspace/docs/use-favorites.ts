import { useMemo } from 'react';

import { useDocs } from '@busypeople/app/pages/workspace/docs/use-docs';
import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

/**
 * The user's favorite pages (200 at most), read again with the documents
 * area; starred and unstarred here (the area then reads them again).
 */
export function useFavorites() {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { refresh, round } = useDocs();
    const workspaceId = workspace?.id ?? '';
    const query = useAPIQuery(
        () => api.documentsFavoritesGet(workspaceId),
        [api, round, workspaceId],
        '@busypeople/app/pages/workspace/docs/use-favorites',
    );
    const list = useMemo(() => query.data?.list ?? [], [query.data]);
    const ids = useMemo(() => new Set(list.map((d) => d.id)), [list]);

    const toggle = async (id: string) => {
        const starred = ids.has(id);
        try {
            if (starred) {
                await api.documentsDocumentIdFavoriteDelete(workspaceId, id);
            } else {
                await api.documentsDocumentIdFavoritePut(workspaceId, id);
            }
            refresh();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/docs/use-favorites',
            ).debug('favorite not changed', describeError(err));
            toast.error(
                starred
                    ? __('The page could not be removed from your favorites.')
                    : __('The page could not be added to your favorites.'),
            );
        }
    };

    return { isFavorite: (id: string) => ids.has(id), list, toggle };
}
