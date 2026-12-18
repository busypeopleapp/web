import React from 'react';

import E2EEContext from '@busypeople/ui/hooks/e2ee/context';

/** End-to-end encryption on this browser: see {@link E2EEContext}. */
const useE2EE = () => React.useContext(E2EEContext);
export default useE2EE;
