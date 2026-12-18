import * as React from 'react';

import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { prefersQrImage, readQrImage } from '@busypeople/ui/lib/qr-image';
import { cn } from '@busypeople/ui/lib/utils';

import jsQR from 'jsqr';
import { Camera, ImageUp } from 'lucide-react';

interface IQrScannerProps {
    className?: string;
    /** A QR code was read: what it holds (the camera stops). */
    onScan: (value: string) => void;
}

/**
 * Reads a QR code: on a computer, from an image of it (dropped, picked or
 * pasted), on a phone with the camera; either way, the other one a click
 * away.
 */
function QrScanner({ className, onScan }: IQrScannerProps) {
    const { __ } = useI18N();
    const [mode, setMode] = React.useState<'camera' | 'image'>(() =>
        prefersQrImage() ? 'image' : 'camera',
    );
    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            {mode === 'camera' ? (
                <CameraScanner className={className} onScan={onScan} />
            ) : (
                <ImageScanner className={className} onScan={onScan} />
            )}
            <Button
                className={cn('self-center')}
                size="sm"
                type="button"
                variant="ghost"
                onClick={() => setMode(mode === 'camera' ? 'image' : 'camera')}
            >
                {mode === 'camera' ? <ImageUp /> : <Camera />}
                {mode === 'camera'
                    ? __('Use an image instead')
                    : __('Use the camera instead')}
            </Button>
        </div>
    );
}

/**
 * Reads a QR code from an image: dropped here, picked, or pasted (⌘V).
 * Says when it holds none.
 */
function ImageScanner({ className, onScan }: IQrScannerProps) {
    const { __ } = useI18N();
    const input = React.useRef<HTMLInputElement>(null);
    const [over, setOver] = React.useState(false);
    const [reading, setReading] = React.useState(false);
    const [problem, setProblem] = React.useState<null | string>(null);
    const onScanRef = React.useRef(onScan);
    React.useEffect(() => {
        onScanRef.current = onScan;
    }, [onScan]);

    const read = React.useCallback(
        async (file: File | undefined) => {
            if (!file) return;
            if (!file.type.startsWith('image/')) {
                setProblem(__('That’s not an image.'));
                return;
            }
            setReading(true);
            setProblem(null);
            try {
                const value = await readQrImage(file);
                if (value) onScanRef.current(value);
                else setProblem(__('No QR code found in this image.'));
            } catch {
                setProblem(__('This image could not be read.'));
            } finally {
                setReading(false);
            }
        },
        [__],
    );

    // Pasted anywhere while shown: a screenshot copied.
    React.useEffect(() => {
        const paste = (e: ClipboardEvent) => {
            const file = [...(e.clipboardData?.files ?? [])].find((f) =>
                f.type.startsWith('image/'),
            );
            if (file) {
                e.preventDefault();
                void read(file);
            }
        };
        window.addEventListener('paste', paste);
        return () => window.removeEventListener('paste', paste);
    }, [read]);

    return (
        <div
            className={cn(
                'aspect-square',
                'border-2',
                'border-dashed',
                'flex',
                'flex-col',
                'gap-3',
                'items-center',
                'justify-center',
                'p-6',
                'rounded-md',
                'text-center',
                'w-full',

                over
                    ? 'border-primary bg-primary/5'
                    : 'border-muted-foreground/30',
                className,
            )}
            data-slot="qr-image-drop"
            onDragLeave={() => setOver(false)}
            onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
            }}
            onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                void read(e.dataTransfer.files[0]);
            }}
        >
            <ImageUp
                aria-hidden
                className={cn('size-8', 'text-muted-foreground')}
            />
            <p className={cn('max-w-64', 'text-muted-foreground', 'text-sm')}>
                {__(
                    'Drop an image of the QR code here (a screenshot, a photo), or paste it.',
                )}
            </p>
            <Button
                disabled={reading}
                size="sm"
                type="button"
                variant="outline"
                onClick={() => input.current?.click()}
            >
                {__('Choose an image')}
            </Button>
            <input
                accept="image/*"
                aria-label={__('Choose an image')}
                className={cn('hidden')}
                ref={input}
                type="file"
                onChange={(e) => {
                    void read(e.target.files?.[0]);
                    e.target.value = '';
                }}
            />
            {problem && (
                <p className={cn('text-destructive', 'text-sm')} role="alert">
                    {problem}
                </p>
            )}
        </div>
    );
}

/**
 * Reads a QR code with the camera (the back one when there is one), frame
 * by frame in the page, then stops the camera. Says when there's no
 * camera, or it was refused.
 */
function CameraScanner({ className, onScan }: IQrScannerProps) {
    const { __ } = useI18N();
    const video = React.useRef<HTMLVideoElement>(null);
    const [problem, setProblem] = React.useState<null | string>(null);
    const onScanRef = React.useRef(onScan);
    React.useEffect(() => {
        onScanRef.current = onScan;
    }, [onScan]);

    React.useEffect(() => {
        let stream: MediaStream | null = null;
        let frame = 0;
        let stopped = false;
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', { willReadFrequently: true });

        const stop = () => {
            stopped = true;
            cancelAnimationFrame(frame);
            for (const track of stream?.getTracks() ?? []) track.stop();
        };

        const tick = () => {
            const v = video.current;
            if (stopped || !v || !context) return;
            if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
                canvas.width = v.videoWidth;
                canvas.height = v.videoHeight;
                context.drawImage(v, 0, 0);
                const image = context.getImageData(
                    0,
                    0,
                    canvas.width,
                    canvas.height,
                );
                const found = jsQR(image.data, image.width, image.height);
                if (found?.data) {
                    stop();
                    onScanRef.current(found.data);
                    return;
                }
            }
            frame = requestAnimationFrame(tick);
        };

        if (!navigator.mediaDevices?.getUserMedia) {
            setProblem(__('This browser has no camera access.'));
            return;
        }
        navigator.mediaDevices
            .getUserMedia({ video: { facingMode: 'environment' } })
            .then((s) => {
                stream = s;
                if (stopped) return stop();
                if (video.current) {
                    video.current.srcObject = s;
                    void video.current.play();
                }
                frame = requestAnimationFrame(tick);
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

    if (problem) {
        return (
            <p className={cn('text-destructive', 'text-sm')} role="alert">
                {problem}
            </p>
        );
    }
    return (
        <video
            aria-label={__('Camera, reading a QR code')}
            className={cn(
                'aspect-square',
                'bg-black',
                'object-cover',
                'rounded-md',
                'w-full',

                className,
            )}
            muted
            playsInline
            ref={video}
        />
    );
}

export { QrScanner };
