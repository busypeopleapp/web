import React from 'react';

import NoStorage from '@busypeople/lib/storage/NoStorage';
import Storage from '@busypeople/lib/storage/Storage';

const StorageContext = React.createContext(new Storage(new NoStorage()));
StorageContext.displayName = '@busypeople/ui/storage';
export default StorageContext;
