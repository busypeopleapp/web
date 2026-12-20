import type { ICameraEffects } from '@busypeople/ui/hooks/calls/camera-context';

/**
 * No effects: the camera as it is. What the calls get without a
 * `CameraEffectsProvider` (React Native).
 */
const noCameraEffects: ICameraEffects = {
    apply: async (media, background, centered) => {
        if (!media) return true;
        await media.setProcessing({ background: null, centered: false });
        return background.kind === 'none' && !centered;
    },
    supported: false,
};

export default noCameraEffects;
