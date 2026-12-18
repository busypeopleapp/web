import React from 'react';

import CallsContext from '@busypeople/ui/hooks/calls/context';

/** Calls of the workspace's chats: see {@link CallsContext}. */
const useCalls = () => React.useContext(CallsContext);
export default useCalls;
