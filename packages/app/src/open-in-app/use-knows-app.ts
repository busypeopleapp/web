import React from 'react';

import { appLinks } from '@busypeople/app/open-in-app/browser';
import usePlatform from '@busypeople/app/platform/use';

/**
 * Whether this browser knows the BusyPeople app is installed on this
 * device (it signed in through it): its links section is shown then.
 */
export default function useKnowsApp(): boolean {
    const { kind } = usePlatform();
    const [known] = React.useState(() => kind === 'web' && !!appLinks());
    return known;
}
