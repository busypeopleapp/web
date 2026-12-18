import React from 'react';

import AsyncMemoryStorage from '@busypeople/lib/storage/AsyncMemoryStorage';
import AsyncStorage from '@busypeople/lib/storage/AsyncStorage';
import type { IAsyncStorer } from '@busypeople/lib/storage/asyncStorer';
import IndexedDBStorage from '@busypeople/lib/storage/IndexedDBStorage';
import AsyncStorageContext from '@busypeople/ui/hooks/async-storage/context';
import useLogger from '@busypeople/ui/hooks/logger/use';

export interface IAsyncStorageProviderProps {
    /**
     * Storer to use.
     *
     * @defaultValue IndexedDB if available or memory storage.
     */
    storer?: IAsyncStorer;
}

/**
 * Asynchronous storage provider: IndexedDB, for what's too big or too
 * structured for local storage.
 */
export default function Provider(
    props: React.PropsWithChildren<IAsyncStorageProviderProps>,
) {
    const { logger } = useLogger();

    // Built once per storer and logger: a new AsyncStorage on every render
    // would re-run every effect that depends on it.
    const storage = React.useMemo(() => {
        let storer: IAsyncStorer;

        if (props.storer) {
            storer = props.storer;
        } else if (IndexedDBStorage.isSupported()) {
            storer = new IndexedDBStorage();
        } else {
            storer = new AsyncMemoryStorage();
        }
        return new AsyncStorage(storer, logger);
    }, [logger, props.storer]);

    return (
        <AsyncStorageContext.Provider value={storage}>
            {props.children}
        </AsyncStorageContext.Provider>
    );
}
