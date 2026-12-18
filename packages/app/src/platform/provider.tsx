import * as React from 'react';

import PlatformContext, {
    type IPlatform,
} from '@busypeople/app/platform/context';

interface IPlatformProviderProps {
    /** The platform, the same object on every render. */
    platform: IPlatform;
}

/** Gives the pages the platform running them. */
export default function PlatformProvider({
    children,
    platform,
}: React.PropsWithChildren<IPlatformProviderProps>) {
    return (
        <PlatformContext.Provider value={platform}>
            {children}
        </PlatformContext.Provider>
    );
}
