import * as React from 'react';

import { Button } from '@busypeople/ui/components/button';
import { CameraCapture } from '@busypeople/ui/components/camera-capture';
import { PictureCropper } from '@busypeople/ui/components/picture-cropper';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import useHasCamera from '@busypeople/ui/hooks/calls/use-has-camera';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Camera, ImageDown, ImageUp, Trash2 } from 'lucide-react';

/** The image types a picture is taken from. */
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';

interface IPicturePickerProps {
    /** One may be set (pictures on in the workspace); else only removed. */
    canUpload?: boolean;
    /**
     * Below the buttons, a zone to drop an image on (or click). Not on
     * touch screens.
     */
    dropZone?: boolean;
    /** A picture is set: then it can be removed. */
    hasPicture: boolean;
    /** Removes it; none: not offered. */
    onRemove?: () => Promise<void>;
    /** Saves the square picked; resolves once saved. */
    onSave: (picture: Blob) => Promise<void>;
    /** The cropper's title: "Your picture"… */
    title: string;
}

/**
 * Sets a profile picture: an image picked, or a photo taken with the
 * camera when the device has one, or dropped on its zone (`dropZone`),
 * then framed in the cropper; and its removal. In a read-only workspace,
 * nothing to pick: a note says why.
 */
export function PicturePicker({
    canUpload = true,
    dropZone,
    hasPicture,
    onRemove,
    onSave,
    title,
}: IPicturePickerProps) {
    const { __ } = useI18N();
    const hasCamera = useHasCamera();
    const input = React.useRef<HTMLInputElement>(null);
    const [file, setFile] = React.useState<File | null>(null);
    const [shooting, setShooting] = React.useState(false);
    const [removing, setRemoving] = React.useState(false);
    const [over, setOver] = React.useState(false);
    const { readOnly } = useWorkspaceState();

    if (readOnly) {
        return <ReadOnlyNote className={cn('justify-start', 'px-0')} />;
    }

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-2')}
            data-slot="picture-picker"
        >
            <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                {canUpload && (
                    <Button
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={() => input.current?.click()}
                    >
                        <ImageUp />
                        {hasPicture
                            ? __('Change the picture')
                            : __('Choose a picture')}
                    </Button>
                )}
                {canUpload && hasCamera && (
                    <Button
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={() => setShooting(true)}
                    >
                        <Camera />
                        {__('Take a picture')}
                    </Button>
                )}
                {hasPicture && onRemove && (
                    <Button
                        disabled={removing}
                        size="sm"
                        type="button"
                        variant="ghost"
                        onClick={() => {
                            setRemoving(true);
                            void onRemove().finally(() => setRemoving(false));
                        }}
                    >
                        <Trash2 />
                        {__('Remove the picture')}
                    </Button>
                )}
            </div>
            {canUpload && dropZone && (
                <button
                    className={cn(
                        'border',
                        'border-dashed',
                        'cursor-pointer',
                        'flex-col',
                        'gap-1',
                        'hidden',
                        'hover:bg-accent/50',
                        'items-center',
                        'justify-center',
                        'p-4',
                        'pointer-fine:flex',
                        'rounded-md',
                        'text-muted-foreground',
                        'text-sm',
                        'transition-colors',

                        over && 'bg-accent',
                        over && 'border-primary',
                        over && 'text-foreground',
                    )}
                    data-slot="picture-picker-drop"
                    data-state={over ? 'over' : 'idle'}
                    type="button"
                    onClick={() => input.current?.click()}
                    onDragLeave={(e) => {
                        // Onto its own icon or text: still over it.
                        if (
                            !e.currentTarget.contains(e.relatedTarget as Node)
                        ) {
                            setOver(false);
                        }
                    }}
                    onDragOver={(e) => {
                        // Files only: dropping one is allowed.
                        if (!e.dataTransfer.types.includes('Files')) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                        setOver(true);
                    }}
                    onDrop={(e) => {
                        e.preventDefault();
                        setOver(false);
                        // The cropper says when it isn't a usable image.
                        const dropped = e.dataTransfer.files[0];
                        if (dropped) setFile(dropped);
                    }}
                >
                    <ImageDown aria-hidden className={cn('size-5')} />
                    {over
                        ? __('Drop the image to frame it')
                        : __('Drop an image here, or click to choose one')}
                </button>
            )}
            <input
                accept={ACCEPT}
                aria-label={__('Choose a picture')}
                className={cn('hidden')}
                ref={input}
                type="file"
                onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    e.target.value = '';
                }}
            />
            <CameraCapture
                open={shooting}
                onCapture={(photo) => {
                    setShooting(false);
                    setFile(photo);
                }}
                onOpenChange={setShooting}
            />
            <PictureCropper
                file={file}
                title={title}
                onOpenChange={(open) => !open && setFile(null)}
                onSave={async (picture) => {
                    await onSave(picture);
                    setFile(null);
                }}
            />
        </div>
    );
}
