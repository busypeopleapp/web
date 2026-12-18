import React from 'react';

import TransportContext from '@busypeople/ui/hooks/transport/context';

/** How the app reaches the server (see `ITransport`). */
const useTransport = () => React.useContext(TransportContext);
export default useTransport;
