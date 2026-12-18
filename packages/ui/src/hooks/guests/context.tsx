import React from 'react';

import type { GuestsClient } from '@busypeople/lib/guests/client';

/** The API of the guests' pages; null outside its provider. */
const GuestsContext = React.createContext<GuestsClient | null>(null);
GuestsContext.displayName = '@busypeople/ui/guests';

export default GuestsContext;
