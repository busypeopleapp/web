import React from 'react';

import { getLogger } from '@busypeople/lib/logger/get';
import LoggerContext from '@busypeople/ui/hooks/logger/context';

import { Logger } from 'tslog';

export interface ILoggerProviderProps {
    /**
     * Logger to use.
     */
    logger?: Logger<unknown>;
}

/**
 * Provides a logger to the application.
 *
 * The context value only changes when the `logger` prop changes, so hooks can
 * list `getLogger` in their effect dependencies without re-running on every
 * render.
 */
export default function Provider(
    props: React.PropsWithChildren<ILoggerProviderProps>,
) {
    const value = React.useMemo(() => {
        const root = props.logger ?? getLogger('');
        return {
            getLogger: (name: string) => getLogger(name, root),
            logger: root,
        };
    }, [props.logger]);

    return (
        <LoggerContext.Provider value={value}>
            {props.children}
        </LoggerContext.Provider>
    );
}
