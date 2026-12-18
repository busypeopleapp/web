import React from 'react';

import type { ReferenceKind } from '@busypeople/lib/documents/references';
import ReferencesContext, {
    type IResolvedByKind,
} from '@busypeople/ui/hooks/references/context';

/** The references resolved around, from the nearest `ReferencesProvider`. */
export const useReferences = () => React.useContext(ReferencesContext);

/**
 * What the server says of an item (asked for once shown): undefined until
 * resolved.
 */
function useReference<K extends ReferenceKind>(
    kind: K,
    id: string,
): IResolvedByKind[K] | undefined {
    const { get, request } = useReferences();
    React.useEffect(() => {
        if (id) request([{ id, kind }]);
    }, [id, kind, request]);
    return id ? get(kind, id) : undefined;
}

/** Whether a file may be shown: `pending` until known. */
export type FileAvailability = 'deleted' | 'ok' | 'pending' | 'restricted';

/**
 * Whether a file of a document may be loaded: once the server says the
 * user can read it. Restricted or deleted, it isn't loaded at all.
 * Outside a `ReferencesProvider`, files load right away.
 */
export function useFileAvailability(id: null | string): FileAvailability {
    const { active, get, request } = useReferences();
    React.useEffect(() => {
        if (active && id) request([{ id, kind: 'file' }]);
    }, [active, id, request]);
    if (!active || !id) return 'ok';
    const value = get('file', id);
    if (!value) return 'pending';
    if (value.deleted) return 'deleted';
    if (value.restricted) return 'restricted';
    return 'ok';
}

export default useReference;
