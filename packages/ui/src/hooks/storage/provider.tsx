import React from 'react';

import LocalStorage from '@busypeople/lib/storage/LocalStorage';
import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import Storage from '@busypeople/lib/storage/Storage';
import { IStorer } from '@busypeople/lib/storage/storer';
import useLogger from '@busypeople/ui/hooks/logger/use';
import StorageContext from '@busypeople/ui/hooks/storage/context';

export interface IStorageProviderProps {
    /**
     * Storer to use.
     *
     * @defaultValue LocalStorage if available or memory storage.
     */
    storer?: IStorer;
}

/**
 * Storage provider.
 */
export default function Provider(
    props: React.PropsWithChildren<IStorageProviderProps>,
) {
    const { logger } = useLogger();

    // Built once per storer and logger: a new Storage on every render would
    // re-run every effect that depends on it.
    const storage = React.useMemo(() => {
        let storer: IStorer;

        if (props.storer) {
            storer = props.storer;
        } else if (LocalStorage.isSupported()) {
            storer = new LocalStorage();
        } else {
            storer = new MemoryStorage();
        }
        return new Storage(storer, logger);
    }, [logger, props.storer]);

    return (
        <StorageContext.Provider value={storage}>
            {props.children}
        </StorageContext.Provider>
    );
}
