import React from 'react';

export interface IBPValue {
    /**
     * Whether all embedded providers are ready.
     */
    ready: boolean;
}

/**
 * React context for the top-level BusyPeople provider state.
 */
const BPContext = React.createContext<IBPValue>({ ready: false });
BPContext.displayName = '@busypeople/ui/bp';
export default BPContext;
