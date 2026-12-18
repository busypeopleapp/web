import * as React from 'react';

import {
    centerCrop,
    clampCrop,
    type ICropView,
} from '@busypeople/lib/members/pictures';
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
import { exportPicture, readPicture } from '@busypeople/ui/lib/picture-image';
import { cn } from '@busypeople/ui/lib/utils';

import { ZoomIn, ZoomOut } from 'lucide-react';

/** The cropper's side, in px. */
const VIEW = 288;
/** The zoom's bounds. */
const MAX_ZOOM = 4;

interface IPictureCropperProps {
    /** The picked image; none: closed. */
    file: File | null;
    onOpenChange: (open: boolean) => void;
    /**
     * The square to upload; resolves once saved (the dialog then closes),
     * rejects with what to say (said under the image, the dialog open).
     */
    onSave: (picture: Blob) => Promise<void>;
    /** Who it's for: "Your picture", "Ada's picture"… */
    title: string;
}

/**
 * Crops a picked image into a square picture: dragged and zoomed under a
 * round preview, exported at 512 px (JPEG, or PNG when transparent). Says
 * why a file can't be one (format, weight, too small, animated).
 */
export function PictureCropper({
    file,
    onOpenChange,
    onSave,
    title,
}: IPictureCropperProps) {
    const { __ } = useI18N();
    const [bitmap, setBitmap] = React.useState<ImageBitmap | null>(null);
    const [src, setSrc] = React.useState<null | string>(null);
    const [problem, setProblem] = React.useState<null | string>(null);
    const [view, setView] = React.useState<ICropView | null>(null);
    const [saving, setSaving] = React.useState(false);
    const [saveError, setSaveError] = React.useState<null | string>(null);
    const drag = React.useRef<null | { x: number; y: number }>(null);
    // The decoded image freed once replaced or closed.
    React.useEffect(() => () => bitmap?.close(), [bitmap]);

    const messages: Record<string, string> = {
        animated: __('Animated pictures aren’t taken: pick a still image.'),
        format: __('Pick a JPEG, PNG, WebP or GIF image.'),
        size: __('The image is too heavy: 5 MB at most.'),
        small: __('The image is too small: 128 × 128 pixels at least.'),
        unreadable: __('This image could not be read.'),
    };

    React.useEffect(() => {
        setBitmap(null);
        setView(null);
        setProblem(null);
        setSaveError(null);
        if (!file) return;
        let cancelled = false;
        const url = URL.createObjectURL(file);
        setSrc(url);
        void readPicture(file).then((read) => {
            if (cancelled) {
                read.bitmap?.close();
                return;
            }
            if (read.problem) {
                setProblem(read.problem);
                return;
            }
            setBitmap(read.bitmap);
            setView(
                centerCrop({
                    height: read.bitmap.height,
                    view: VIEW,
                    width: read.bitmap.width,
                    zoom: 1,
                }),
            );
        });
        return () => {
            cancelled = true;
            URL.revokeObjectURL(url);
        };
    }, [file]);

    /** Zoomed around the center of the view. */
    const zoomTo = (zoom: number) =>
        setView((v) => {
            if (!v) return v;
            const next = Math.min(MAX_ZOOM, Math.max(1, zoom));
            const ratio = next / v.zoom;
            const center = VIEW / 2;
            return clampCrop({
                ...v,
                x: center - (center - v.x) * ratio,
                y: center - (center - v.y) * ratio,
                zoom: next,
            });
        });

    const save = async () => {
        if (!bitmap || !view) return;
        setSaving(true);
        setSaveError(null);
        try {
            await onSave(await exportPicture(bitmap, view));
        } catch (err) {
            setSaveError(
                err instanceof Error && err.message
                    ? err.message
                    : __('The picture could not be saved.'),
            );
        } finally {
            setSaving(false);
        }
    };

    const scale = view
        ? (VIEW / Math.min(view.width, view.height)) * view.zoom
        : 1;

    return (
        <Dialog open={!!file} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn('sm:max-w-sm')}
                data-slot="picture-cropper"
            >
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>
                        {__('Drag to place it, zoom to frame it.')}
                    </DialogDescription>
                </DialogHeader>
                {problem ? (
                    <p
                        className={cn('text-destructive', 'text-sm')}
                        role="alert"
                    >
                        {messages[problem]}
                    </p>
                ) : (
                    <div
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-3',
                            'items-center',
                        )}
                    >
                        <div
                            aria-label={__('Picture, to place and zoom')}
                            className={cn(
                                'active:cursor-grabbing',
                                'bg-muted',
                                'cursor-grab',
                                'overflow-hidden',
                                'relative',
                                'rounded-md',
                                'touch-none',
                            )}
                            data-slot="picture-cropper-view"
                            role="img"
                            style={{ height: VIEW, width: VIEW }}
                            tabIndex={0}
                            onKeyDown={(e) => {
                                const step = e.shiftKey ? 20 : 5;
                                const moves: Record<string, [number, number]> =
                                    {
                                        ArrowDown: [0, -step],
                                        ArrowLeft: [step, 0],
                                        ArrowRight: [-step, 0],
                                        ArrowUp: [0, step],
                                    };
                                const move = moves[e.key];
                                if (move) {
                                    e.preventDefault();
                                    setView((v) =>
                                        v
                                            ? clampCrop({
                                                  ...v,
                                                  x: v.x + move[0],
                                                  y: v.y + move[1],
                                              })
                                            : v,
                                    );
                                } else if (e.key === '+' || e.key === '=') {
                                    zoomTo((view?.zoom ?? 1) + 0.1);
                                } else if (e.key === '-') {
                                    zoomTo((view?.zoom ?? 1) - 0.1);
                                }
                            }}
                            onPointerDown={(e) => {
                                e.currentTarget.setPointerCapture(e.pointerId);
                                drag.current = { x: e.clientX, y: e.clientY };
                            }}
                            onPointerMove={(e) => {
                                const from = drag.current;
                                if (!from) return;
                                drag.current = { x: e.clientX, y: e.clientY };
                                setView((v) =>
                                    v
                                        ? clampCrop({
                                              ...v,
                                              x: v.x + e.clientX - from.x,
                                              y: v.y + e.clientY - from.y,
                                          })
                                        : v,
                                );
                            }}
                            onPointerUp={() => {
                                drag.current = null;
                            }}
                            onWheel={(e) =>
                                zoomTo((view?.zoom ?? 1) - e.deltaY / 500)
                            }
                        >
                            {view && src && (
                                <img
                                    alt=""
                                    className={cn(
                                        'absolute',
                                        'left-0',
                                        'max-w-none',
                                        'origin-top-left',
                                        'pointer-events-none',
                                        'select-none',
                                        'top-0',
                                    )}
                                    draggable={false}
                                    src={src}
                                    style={{
                                        height: view.height,
                                        transform: `translate(${view.x}px, ${view.y}px) scale(${scale})`,
                                        width: view.width,
                                    }}
                                />
                            )}
                            {/* The round preview: what's outside is dimmed. */}
                            <div
                                aria-hidden
                                className={cn(
                                    'absolute',
                                    'inset-0',
                                    'pointer-events-none',
                                    'rounded-full',
                                    'shadow-[0_0_0_999px_rgb(0_0_0/0.5)]',
                                )}
                            />
                        </div>
                        <label
                            className={cn(
                                'flex',
                                'gap-2',
                                'items-center',
                                'text-muted-foreground',
                                'w-full',
                            )}
                        >
                            <ZoomOut aria-hidden className={cn('size-4')} />
                            <input
                                aria-label={__('Zoom')}
                                className={cn('accent-primary', 'flex-1')}
                                disabled={!view}
                                max={MAX_ZOOM}
                                min={1}
                                step={0.01}
                                type="range"
                                value={view?.zoom ?? 1}
                                onChange={(e) => zoomTo(Number(e.target.value))}
                            />
                            <ZoomIn aria-hidden className={cn('size-4')} />
                        </label>
                    </div>
                )}
                {saveError && (
                    <p
                        className={cn('text-destructive', 'text-sm')}
                        data-slot="picture-cropper-error"
                        role="alert"
                    >
                        {saveError}
                    </p>
                )}
                <DialogFooter>
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={() => onOpenChange(false)}
                    >
                        {__('Cancel')}
                    </Button>
                    <Button
                        disabled={!view || saving}
                        type="button"
                        onClick={() => void save()}
                    >
                        {__('Save the picture')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
