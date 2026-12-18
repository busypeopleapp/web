import React, { useCallback, useMemo, useState } from 'react';

import {
    HeaderContext,
    STORAGE_KEY,
} from '@busypeople/ui/hooks/header/context';
import useStorage from '@busypeople/ui/hooks/storage/use';

/**
 * The pages' header choice, compact or full, kept on this device: chosen
 * on one page (or in the preferences), every page follows at once.
 *
 * @remarks Requires a `StorageProvider` in the component tree.
 */
export default function HeaderProvider({ children }: React.PropsWithChildren) {
    const store = useStorage();
    const [compact, setCompactState] = useState(
        () => store.get(STORAGE_KEY) === 'compact',
    );

    const setCompact = useCallback(
        (next: boolean) => {
            if (next) store.set(STORAGE_KEY, 'compact', null);
            else store.delete(STORAGE_KEY);
            setCompactState(next);
        },
        [store],
    );

    const value = useMemo(
        () => ({ compact, setCompact }),
        [compact, setCompact],
    );
    return (
        <HeaderContext.Provider value={value}>
            {children}
        </HeaderContext.Provider>
    );
}
