import React from 'react';

import APIContext from '@busypeople/ui/hooks/api/context';

/**
 * Returns the current BusyPeople API instances from {@link APIContext}.
 */
const useAPI = () => React.useContext(APIContext);
export default useAPI;
