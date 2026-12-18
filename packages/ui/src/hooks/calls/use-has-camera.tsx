import React from 'react';

/**
 * Whether this device has a camera (to take a picture), kept up as one is
 * plugged or unplugged. Known without asking for it: the browser lists a
 * camera before it's allowed, without its name.
 */
export default function useHasCamera(): boolean {
    const [has, setHas] = React.useState(false);
    React.useEffect(() => {
        const media = navigator.mediaDevices;
        if (!media?.enumerateDevices || !media.getUserMedia) return;
        let cancelled = false;
        const read = () =>
            media
                .enumerateDevices()
                .then(
                    (list) =>
                        !cancelled &&
                        setHas(list.some((d) => d.kind === 'videoinput')),
                )
                .catch(() => undefined);
        void read();
        media.addEventListener('devicechange', read);
        return () => {
            cancelled = true;
            media.removeEventListener('devicechange', read);
        };
    }, []);
    return has;
}
