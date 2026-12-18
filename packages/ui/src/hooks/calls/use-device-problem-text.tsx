import React from 'react';

import type { IDeviceProblems } from '@busypeople/lib/chats/media-problem';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * Says why the camera or the microphone can't start, naming the one that
 * can't (both when neither can), and what to do: `null` when both work.
 */
export default function useDeviceProblemText(): (
    problems: IDeviceProblems,
) => null | string {
    const { __ } = useI18N();
    return React.useCallback(
        ({ camera, microphone }: IDeviceProblems) => {
            const cameraText =
                camera === 'busy'
                    ? __(
                          'Your camera can’t start: another app may be using it. Close that app, or restart your browser, then turn the camera on again.',
                      )
                    : camera === 'denied'
                      ? __(
                            'Your camera is blocked. Allow it in your browser’s site settings, and in your system’s privacy settings.',
                        )
                      : camera === 'missing'
                        ? __('No camera was found.')
                        : null;
            const microphoneText =
                microphone === 'busy'
                    ? __(
                          'Your microphone can’t start: another app may be using it. Close that app, or restart your browser, then turn the microphone on again.',
                      )
                    : microphone === 'denied'
                      ? __(
                            'Your microphone is blocked. Allow it in your browser’s site settings, and in your system’s privacy settings.',
                        )
                      : microphone === 'missing'
                        ? __('No microphone was found.')
                        : null;
            const texts = [microphoneText, cameraText].filter(
                (text): text is string => !!text,
            );
            return texts.length ? texts.join(' ') : null;
        },
        [__],
    );
}
