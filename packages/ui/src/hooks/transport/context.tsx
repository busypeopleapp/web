import React from 'react';

import type { HTTPAdapter } from '@busypeople/lib/http/logged-axios';
import type { IWebSocketLike } from '@busypeople/lib/realtime/client';

/**
 * How the app reaches the server: the browser's own means by default. The
 * desktop app gives its own, to send through its native side.
 */
export interface ITransport {
    /**
     * Sends every request to the API. Like axios' own adapters, it honors
     * the request's `signal` and rejects with an `AxiosError` holding the
     * response on a 4xx or 5xx: what the app shows depends on it.
     */
    adapter?: HTTPAdapter;
    /** Opens the realtime socket; `new WebSocket(url)` by default. */
    createSocket?: (url: string) => IWebSocketLike;
}

const TransportContext = React.createContext<ITransport>({});
TransportContext.displayName = '@busypeople/ui/transport';

export default TransportContext;
