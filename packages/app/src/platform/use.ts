import React from 'react';

import PlatformContext, {
    type IPlatform,
} from '@busypeople/app/platform/context';

/**
 * The platform running the app (browser or desktop). Throws outside its
 * provider: no default could tell which workspace is open.
 */
export default function usePlatform(): IPlatform {
    const platform = React.useContext(PlatformContext);
    if (!platform) {
        throw new Error('usePlatform must be used in a PlatformProvider');
    }
    return platform;
}
