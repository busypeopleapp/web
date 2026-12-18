import React from 'react';

import PageLocationContext, {
    type IPageLocation,
} from '@busypeople/ui/hooks/page-location/context';

/**
 * Where the user is in the app: from its router, else (stories) from the
 * browser's address.
 */
export default function usePageLocation(): IPageLocation {
    return React.useContext(PageLocationContext) ?? window.location;
}
