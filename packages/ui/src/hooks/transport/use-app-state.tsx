import React from 'react';

import type { IAppState } from '@busypeople/ui/hooks/transport/context';
import useTransport from '@busypeople/ui/hooks/transport/use';
import { hasDOMEvents, pageAppState } from '@busypeople/ui/lib/app-state';

/**
 * Where the app hears that it came back, went away or is used: the
 * platform's (`ITransport.appState`), or the page's events. `page`: the
 * app runs in a page of its own, whose other events (`beforeunload`,
 * `storage`…) mean something; false when the platform gives its app state
 * or has no DOM.
 */
export default function useAppState(): { appState: IAppState; page: boolean } {
    const { appState } = useTransport();
    return React.useMemo(
        () =>
            appState
                ? { appState, page: false }
                : { appState: pageAppState, page: hasDOMEvents() },
        [appState],
    );
}
