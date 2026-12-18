import React from 'react';

import StorageContext from '@busypeople/ui/hooks/storage/context';

const useStorage = () => React.useContext(StorageContext);
export default useStorage;
