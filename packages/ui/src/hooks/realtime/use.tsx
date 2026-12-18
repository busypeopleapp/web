import React from 'react';

import RealtimeContext from '@busypeople/ui/hooks/realtime/context';

/** The realtime socket, from the nearest `RealtimeProvider`. */
const useRealtime = () => React.useContext(RealtimeContext);
export default useRealtime;
