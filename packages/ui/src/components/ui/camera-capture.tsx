import * as React from 'react';

import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Camera } from 'lucide-react';

interface ICameraCaptureProps {
    /** The photo taken, as an image file (the camera then stops). */
    onCapture: (photo: File) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

/**
 * Takes a photo with the camera (the front one on a phone): its preview
 * mirrored, as in a mirror, and the photo as seen. Says when there's no
 * camera, or it's blocked. The camera stops once closed.
 */
export function CameraCapture({
    onCapture,
    onOpenChange,
    open,
}: ICameraCaptureProps) {
    const { __ } = useI18N();
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn('sm:max-w-md')}
                data-slot="camera-capture"
            >
                <DialogHeader>
                    <DialogTitle>{__('Take a picture')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'Face the camera, then take it: you frame it next.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                {/* Mounted while open only: the camera runs while shown. */}
                {open && (
                    <CameraView
                        onCancel={() => onOpenChange(false)}
                        onCapture={onCapture}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

function CameraView({
    onCancel,
    onCapture,
}: {
    onCancel: () => void;
    onCapture: (photo: File) => void;
}) {
    const { __ } = useI18N();
    const video = React.useRef<HTMLVideoElement>(null);
    const [ready, setReady] = React.useState(false);
    const [problem, setProblem] = React.useState<null | string>(null);

    React.useEffect(() => {
        let stream: MediaStream | null = null;
        let stopped = false;
        const stop = () => {
            stopped = true;
            for (const track of stream?.getTracks() ?? []) track.stop();
        };
        if (!navigator.mediaDevices?.getUserMedia) {
            setProblem(__('This browser has no camera access.'));
            return;
        }
        navigator.mediaDevices
            .getUserMedia({
                audio: false,
                video: {
                    facingMode: 'user',
                    height: { ideal: 1280 },
                    width: { ideal: 1280 },
                },
            })
            .then((s) => {
                stream = s;
                if (stopped) return stop();
                if (video.current) {
                    video.current.srcObject = s;
                    void video.current.play();
                }
            })
            .catch((err: unknown) => {
                const name = (err as { name?: string }).name;
                setProblem(
                    name === 'NotAllowedError'
                        ? __(
                              'The camera is blocked: allow it in the browser’s site settings.',
                          )
                        : __('No camera could be opened.'),
                );
            });
        return stop;
    }, [__]);

    /** The frame shown, as a JPEG file, mirrored as in the preview. */
    const take = () => {
        const v = video.current;
        if (!v || !v.videoWidth) return;
        const canvas = document.createElement('canvas');
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        const context = canvas.getContext('2d');
        if (!context) return;
        context.translate(canvas.width, 0);
        context.scale(-1, 1);
        context.drawImage(v, 0, 0);
        canvas.toBlob(
            (blob) => {
                if (blob) {
                    onCapture(
                        new File([blob], 'photo.jpg', { type: 'image/jpeg' }),
                    );
                }
            },
            'image/jpeg',
            0.92,
        );
    };

    return (
        <>
            {problem ? (
                <p className={cn('text-destructive', 'text-sm')} role="alert">
                    {problem}
                </p>
            ) : (
                <video
                    aria-label={__('Camera')}
                    className={cn(
                        '-scale-x-100',
                        'aspect-square',
                        'bg-black',
                        'object-cover',
                        'rounded-md',
                        'w-full',
                    )}
                    data-slot="camera-capture-video"
                    muted
                    playsInline
                    ref={video}
                    onLoadedData={() => setReady(true)}
                />
            )}
            <DialogFooter>
                <Button type="button" variant="ghost" onClick={onCancel}>
                    {__('Cancel')}
                </Button>
                <Button
                    disabled={!ready || !!problem}
                    type="button"
                    onClick={take}
                >
                    <Camera />
                    {__('Take the picture')}
                </Button>
            </DialogFooter>
        </>
    );
}
