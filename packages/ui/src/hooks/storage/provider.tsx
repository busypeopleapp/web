import React from 'react';

import LocalStorage from '@busypeople/lib/storage/LocalStorage';
import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import PrefixedStorage from '@busypeople/lib/storage/PrefixedStorage';
import Storage from '@busypeople/lib/storage/Storage';
import { IStorer } from '@busypeople/lib/storage/storer';
import useLogger from '@busypeople/ui/hooks/logger/use';
import StorageContext from '@busypeople/ui/hooks/storage/context';
import { isDeviceKey } from '@busypeople/ui/hooks/storage/device-keys';
import StorageScopeContext from '@busypeople/ui/hooks/storage/scope-context';

export interface IStorageProviderProps {
    /**
     * Keeps this tree's keys apart from another's sharing the same storage
     * (several workspaces' trees on one origin: the desktop app): every key
     * is put under `<scope>:`, except the device's preferences (the theme,
     * the language…, see `isDeviceKey`), the same for all.
     *
     * @defaultValue None: the keys as they are (a browser tab, whose
     * workspace has its own origin).
     */
    scope?: string;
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
        if (props.scope) {
            const whole = storer;
            storer = new PrefixedStorage(
                whole,
                `${props.scope}:`,
                () =>
                    whole instanceof LocalStorage
                        ? Object.keys(localStorage)
                        : [],
                isDeviceKey,
            );
        }
        return new Storage(storer, logger);
    }, [logger, props.scope, props.storer]);

    return (
        <StorageScopeContext.Provider value={props.scope}>
            <StorageContext.Provider value={storage}>
                {props.children}
            </StorageContext.Provider>
        </StorageScopeContext.Provider>
    );
}
