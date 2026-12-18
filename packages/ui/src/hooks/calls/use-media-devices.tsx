import React from 'react';

/** A microphone, camera or speaker, as the browser lists it. */
export interface IMediaDevice {
    id: string;
    /** Its name; empty before the user allowed the camera or microphone. */
    label: string;
}

/** The devices to pick from. */
export interface IMediaDevices {
    cameras: IMediaDevice[];
    microphones: IMediaDevice[];
    /** Empty where the browser can't pick the speaker (Safari, Firefox). */
    speakers: IMediaDevice[];
}

const NONE: IMediaDevices = { cameras: [], microphones: [], speakers: [] };

/** Whether this browser can play sound on a chosen speaker. */
function canPickSpeaker(): boolean {
    return (
        typeof HTMLMediaElement !== 'undefined' &&
        'setSinkId' in HTMLMediaElement.prototype
    );
}

/**
 * The microphones, cameras and speakers of this computer, kept up as they
 * are plugged or unplugged. `active`: listed while true (names come once
 * the camera or microphone is allowed, so read again when it changes).
 */
export default function useMediaDevices(active: boolean): IMediaDevices {
    const [devices, setDevices] = React.useState<IMediaDevices>(NONE);

    React.useEffect(() => {
        const media = navigator.mediaDevices;
        if (!active || !media?.enumerateDevices) return;
        let cancelled = false;
        const read = () =>
            media
                .enumerateDevices()
                .then((list) => {
                    if (cancelled) return;
                    // The "default" and "communications" entries repeat a
                    // device: the default is offered apart.
                    const of = (kind: MediaDeviceKind) =>
                        list
                            .filter(
                                (d) =>
                                    d.kind === kind &&
                                    d.deviceId &&
                                    d.deviceId !== 'default' &&
                                    d.deviceId !== 'communications',
                            )
                            .map((d) => ({ id: d.deviceId, label: d.label }));
                    setDevices({
                        cameras: of('videoinput'),
                        microphones: of('audioinput'),
                        speakers: canPickSpeaker() ? of('audiooutput') : [],
                    });
                })
                .catch(() => undefined);
        void read();
        media.addEventListener('devicechange', read);
        return () => {
            cancelled = true;
            media.removeEventListener('devicechange', read);
        };
    }, [active]);

    return active ? devices : NONE;
}
