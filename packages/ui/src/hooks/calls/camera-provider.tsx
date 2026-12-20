import React from 'react';

import CameraEffectsContext from '@busypeople/ui/hooks/calls/camera-context';
import useCameraProcessing from '@busypeople/ui/hooks/calls/use-camera-processing';

/**
 * The camera's effects in the calls below (backgrounds, centering), where
 * the browser can run them: a computer that can stream a canvas. Loads
 * their models and images (files of the web app) when first used. Inside
 * the API and workspace providers.
 */
export default function CameraEffectsProvider({
    children,
}: React.PropsWithChildren) {
    const { apply, supported } = useCameraProcessing();
    const value = React.useMemo(
        () => ({ apply, supported }),
        [apply, supported],
    );
    return (
        <CameraEffectsContext.Provider value={value}>
            {children}
        </CameraEffectsContext.Provider>
    );
}
