import React from 'react';

import defaultValue from '@busypeople/ui/hooks/logger/default';

import { Logger } from 'tslog';

export interface ILoggerContextValue {
    /**
     * Get a named logger.
     * @param name - Name of the logger.
     */
    getLogger: (name: string) => Logger<unknown>;

    /**
     * Current logger.
     */
    logger: Logger<unknown>;
}

const ILoggerContext = React.createContext<ILoggerContextValue>(defaultValue);
ILoggerContext.displayName = '@busypeople/ui/logger';
export default ILoggerContext;
