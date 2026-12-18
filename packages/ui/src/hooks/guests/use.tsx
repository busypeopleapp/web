import React from 'react';

import GuestsContext from '@busypeople/ui/hooks/guests/context';

/** The API of the guests' pages, inside a `GuestsProvider`. */
export default function useGuests() {
    const client = React.useContext(GuestsContext);
    if (!client) throw new Error('useGuests needs a GuestsProvider');
    return client;
}
