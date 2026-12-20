import React from 'react';

import CameraEffectsContext from '@busypeople/ui/hooks/calls/camera-context';

/** The camera's effects in calls, or none (see `CameraEffectsProvider`). */
export default function useCameraEffects() {
    return React.useContext(CameraEffectsContext);
}
