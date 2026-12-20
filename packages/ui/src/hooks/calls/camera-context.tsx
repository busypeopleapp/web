import React from 'react';

import type { CallBackground } from '@busypeople/lib/chats/call-setup';
import noCameraEffects from '@busypeople/ui/hooks/calls/camera-default';
import type { LocalMedia } from '@busypeople/ui/lib/call-local-media';

/**
 * What can be done to the camera in a call: a background (blur, an image)
 * and centering on the face.
 */
export interface ICameraEffects {
    /**
     * Puts `background` and `centered` on `media`'s camera; resolves
     * `false` when they couldn't run here: the camera is then shown as it
     * is.
     */
    apply: (
        media: LocalMedia | null,
        background: CallBackground,
        centered: boolean,
    ) => Promise<boolean>;
    /** Whether they can run here. */
    supported: boolean;
}

/**
 * The camera's effects in calls (`CameraEffectsProvider`); none by
 * default. Kept apart from the calls, which never load them: their models
 * and images are files of the web app, that React Native can't bundle.
 */
const CameraEffectsContext =
    React.createContext<ICameraEffects>(noCameraEffects);
CameraEffectsContext.displayName = '@busypeople/ui/calls/camera-effects';

export default CameraEffectsContext;
