import React from 'react';

import BPContext from '@busypeople/ui/hooks/bp/context';

/**
 * Returns whether all BusyPeople providers are ready.
 */
const useBPIsReady = (): boolean => React.useContext(BPContext).ready;
export default useBPIsReady;
