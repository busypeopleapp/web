import React from 'react';

/**
 * The storage scope of this tree (see `StorageProvider`'s `scope`): none
 * when it has the page's storage to itself.
 */
const StorageScopeContext = React.createContext<string | undefined>(undefined);
StorageScopeContext.displayName = '@busypeople/ui/storage-scope';
export default StorageScopeContext;
