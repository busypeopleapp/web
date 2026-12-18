import React from 'react';

import AsyncStorageContext from '@busypeople/ui/hooks/async-storage/context';

/**
 * The asynchronous storage (IndexedDB), from the nearest
 * `AsyncStorageProvider`.
 */
const useAsyncStorage = () => React.useContext(AsyncStorageContext);
export default useAsyncStorage;
