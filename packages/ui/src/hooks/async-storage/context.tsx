import React from 'react';

import AsyncNoStorage from '@busypeople/lib/storage/AsyncNoStorage';
import AsyncStorage from '@busypeople/lib/storage/AsyncStorage';

const AsyncStorageContext = React.createContext(
    new AsyncStorage(new AsyncNoStorage()),
);
AsyncStorageContext.displayName = '@busypeople/ui/async-storage';
export default AsyncStorageContext;
