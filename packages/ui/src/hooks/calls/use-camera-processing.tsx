import React from 'react';

import type { CallBackground } from '@busypeople/lib/chats/call-setup';
import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import type { ICameraEffects } from '@busypeople/ui/hooks/calls/camera-context';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { builtinBackground } from '@busypeople/ui/lib/call-backgrounds';
import {
    canRunEffects,
    type IVideoProcessing,
    type VideoEffect,
    VideoEffectsProcessor,
} from '@busypeople/ui/lib/call-effects';
import type { LocalMedia } from '@busypeople/ui/lib/call-local-media';
import { isDesktop } from '@busypeople/ui/lib/desktop';

/** Builds the camera's effects, for `LocalMedia`. */
const createProcessor = (
    camera: MediaStreamTrack,
    processing: IVideoProcessing,
) => VideoEffectsProcessor.create(camera, processing);

/** Custom backgrounds' images, downloaded once, by workspace and file. */
const customImages = new Map<string, Promise<string>>();

/**
 * Puts the user's choices on a camera: a background (blur, a built-in or
 * custom image) and centering on the face. `supported`: this browser can
 * (a computer that can stream a canvas). `apply` resolves `false` when it
 * couldn't run here: the camera is then shown as it is.
 */
export default function useCameraProcessing(): ICameraEffects {
    const { files } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id;
    const supported = React.useMemo(() => isDesktop() && canRunEffects(), []);

    // A background's effect; none when it's gone.
    const effectOf = React.useCallback(
        async (background: CallBackground): Promise<null | VideoEffect> => {
            switch (background.kind) {
                case 'none':
                    return null;
                case 'blur':
                    return { kind: 'blur', level: background.level };
                case 'builtin': {
                    const builtin = builtinBackground(background.id);
                    return builtin
                        ? { imageURL: builtin.url, kind: 'image' }
                        : null;
                }
                case 'custom': {
                    if (!workspaceId) return null;
                    const key = `${workspaceId}|${background.id}`;
                    let url = customImages.get(key);
                    if (!url) {
                        url = files
                            .filesIdContentGet(workspaceId, background.id, {
                                responseType: 'blob',
                            })
                            .then((res) =>
                                URL.createObjectURL(res.data as Blob),
                            );
                        url.catch(() => customImages.delete(key));
                        customImages.set(key, url);
                    }
                    return url.then(
                        (imageURL) => ({ imageURL, kind: 'image' }) as const,
                        () => null,
                    );
                }
            }
        },
        [files, workspaceId],
    );

    const apply = React.useCallback(
        async (
            media: LocalMedia | null,
            background: CallBackground,
            centered: boolean,
        ) => {
            if (!media) return true;
            if (!supported) {
                await media.setProcessing({
                    background: null,
                    centered: false,
                });
                return background.kind === 'none' && !centered;
            }
            try {
                await media.setProcessing(
                    { background: await effectOf(background), centered },
                    createProcessor,
                );
                return true;
            } catch (err) {
                getLogger('@busypeople/ui/hooks/calls').info(
                    'the camera effects could not run',
                    describeError(err),
                );
                await media.setProcessing({
                    background: null,
                    centered: false,
                });
                return false;
            }
        },
        [effectOf, getLogger, supported],
    );

    return { apply, supported };
}
