import React from 'react';

import StorageScopeContext from '@busypeople/ui/hooks/storage/scope-context';

/**
 * This tree's storage scope (a workspace's, when several share the page's
 * storage), for what keeps its own keys outside `useStorage()` (the call
 * a tab is in, in `sessionStorage`); none in a browser tab.
 */
const useStorageScope = () => React.useContext(StorageScopeContext);
export default useStorageScope;
