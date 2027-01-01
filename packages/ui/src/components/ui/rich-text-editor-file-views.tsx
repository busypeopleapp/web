import { useEffect, useRef, useState } from 'react';

import { viewerKind } from '@busypeople/lib/files/viewer';
import { formatBytes } from '@busypeople/lib/numbers/format';
import { Button } from '@busypeople/ui/components/button';
import { FileViewer } from '@busypeople/ui/components/file-viewer';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import useFileOpener from '@busypeople/ui/hooks/files/use-file-opener';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useFileAvailability } from '@busypeople/ui/hooks/references/use';
import useEditorEditable from '@busypeople/ui/hooks/use-editor-editable';
import {
    FILE_ATTR,
    type IFileNodeOptions,
    useContentURL,
} from '@busypeople/ui/lib/rich-text-files';
import { cn } from '@busypeople/ui/lib/utils';

import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import {
    Download as DownloadIcon,
    File as FileIcon,
    ImageOff as ImageOffIcon,
    Lock as LockIcon,
    Loader2 as LoaderIcon,
    Maximize2 as ExpandIcon,
    MoveHorizontal as ResizeIcon,
    X as XIcon,
} from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';

/**
 * Smallest width, in pixels, an image can be resized to.
 */
const MIN_IMAGE_WIDTH = 32;

/**
 * Width change, in pixels, of one arrow key press on the resize handle
 * (four times as much with Shift).
 */
const RESIZE_STEP = 16;

/**
 * Tracks whether an element is rendered narrower than `width` pixels.
 */
const useIsNarrowerThan = (
    ref: React.RefObject<HTMLElement | null>,
    width: number | null,
) => {
    const [narrower, setNarrower] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (!element || !width) return;
        const check = () =>
            setNarrower(element.getBoundingClientRect().width < width - 1);
        check();
        const observer = new ResizeObserver(check);
        observer.observe(element);
        return () => observer.disconnect();
    }, [ref, width]);

    return narrower;
};

interface IImageLightboxProps {
    alt: string | null;
    height: number | null;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    src: string;
    title: string | null;
    width: number | null;
}

/**
 * The image at its original size, bounded by the viewport, in a dialog.
 */
const ImageLightbox = ({
    alt,
    height,
    onOpenChange,
    open,
    src,
    title,
    width,
}: IImageLightboxProps) => {
    const { __ } = useI18N();

    return (
        <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay
                    className={cn(
                        'bg-black/80',
                        'data-[state=closed]:animate-out',
                        'data-[state=closed]:fade-out-0',
                        'data-[state=open]:animate-in',
                        'data-[state=open]:fade-in-0',
                        'fixed',
                        'inset-0',
                        'z-50',
                    )}
                />
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    className={cn(
                        '-translate-x-1/2',
                        '-translate-y-1/2',
                        'data-[state=closed]:animate-out',
                        'data-[state=closed]:fade-out-0',
                        'data-[state=closed]:zoom-out-95',
                        'data-[state=open]:animate-in',
                        'data-[state=open]:fade-in-0',
                        'data-[state=open]:zoom-in-95',
                        'fixed',
                        'left-1/2',
                        'outline-none',
                        'top-1/2',
                        'z-50',
                    )}
                    data-slot="rich-text-editor-image-dialog"
                >
                    <DialogPrimitive.Title className={cn('sr-only')}>
                        {alt || __('Image')}
                    </DialogPrimitive.Title>
                    <img
                        alt={alt ?? ''}
                        className={cn(
                            'block',
                            'h-auto',
                            'max-h-[calc(100svh-4rem)]',
                            'max-w-[calc(100vw-4rem)]',
                            'rounded-md',
                            'shadow-lg',
                            'w-auto',
                        )}
                        height={height ?? undefined}
                        src={src}
                        title={title ?? undefined}
                        width={width ?? undefined}
                    />
                    <DialogPrimitive.Close
                        aria-label={__('Close')}
                        className={cn(
                            '-right-3',
                            '-top-3',
                            'absolute',
                            'bg-background',
                            'border',
                            'border-input',
                            'cursor-pointer',
                            'flex',
                            'focus-visible:ring-[3px]',
                            'focus-visible:ring-ring/50',
                            'items-center',
                            'justify-center',
                            'outline-none',
                            'rounded-full',
                            'shadow-md',
                            'size-8',
                        )}
                    >
                        <XIcon className={cn('size-4')} />
                    </DialogPrimitive.Close>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
};

/**
 * A button of the image with its tooltip; `hidden` keeps the tooltip
 * closed (while the image is resized).
 */
const ImageButtonTip = ({
    children,
    hidden = false,
    tip,
}: {
    children: React.ReactElement;
    hidden?: boolean;
    tip: string;
}) => (
    <TooltipProvider delayDuration={300}>
        <Tooltip open={hidden ? false : undefined}>
            <TooltipTrigger asChild>{children}</TooltipTrigger>
            <TooltipContent>{tip}</TooltipContent>
        </Tooltip>
    </TooltipProvider>
);

const ImageView = ({
    editor,
    extension,
    node,
    selected,
    updateAttributes,
}: ReactNodeViewProps) => {
    const { __ } = useI18N();
    const { getFiles } = extension.options as IFileNodeOptions;
    const id = node.attrs[FILE_ATTR] as string | null;
    const alt = node.attrs.alt as string | null;
    const title = node.attrs.title as string | null;
    const width = node.attrs.width as number | null;
    const height = node.attrs.height as number | null;
    const displayWidth = node.attrs.displayWidth as number | null;
    // Loaded once the user may read it; never when restricted or deleted.
    const availability = useFileAvailability(id);
    const { error, url } = useContentURL(
        getFiles(),
        availability === 'ok' ? id : null,
    );
    const editable = useEditorEditable(editor);

    const containerRef = useRef<HTMLDivElement>(null);
    const frameRef = useRef<HTMLDivElement>(null);
    const [dragWidth, setDragWidth] = useState<number | null>(null);
    const shownWidth = dragWidth ?? displayWidth ?? width;

    /**
     * Bounds a width between the minimum and the smallest of the original
     * width (images are never upscaled) and the available space.
     */
    const clampWidth = (value: number) => {
        const available = containerRef.current?.clientWidth || Infinity;
        const max = Math.min(width ?? Infinity, available);
        return Math.round(Math.max(MIN_IMAGE_WIDTH, Math.min(value, max)));
    };

    /**
     * Stores the display width in the document. The file is left
     * untouched; the original size is stored as no display width at all.
     */
    const commitWidth = (value: number) => {
        const next = clampWidth(value);
        updateAttributes({
            displayWidth: width !== null && next >= width ? null : next,
        });
    };

    // A document being read can show an image smaller than its original,
    // because it was resized or does not fit: it then opens full size.
    // While editing too, a button opens it: a click on it selects it.
    const narrower = useIsNarrowerThan(frameRef, width);
    const zoomable = !editable && narrower;
    const [fullSize, setFullSize] = useState(false);

    const renderedWidth = () =>
        frameRef.current?.getBoundingClientRect().width ?? shownWidth ?? 0;

    const startResize = (event: React.PointerEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.stopPropagation();
        const handle = event.currentTarget;
        const startX = event.clientX;
        const startWidth = renderedWidth();
        let current = startWidth;
        let moved = false;

        const move = (e: PointerEvent) => {
            moved = true;
            current = clampWidth(startWidth + e.clientX - startX);
            setDragWidth(current);
        };
        const end = () => {
            handle.removeEventListener('pointermove', move);
            handle.removeEventListener('pointerup', end);
            handle.removeEventListener('pointercancel', end);
            setDragWidth(null);
            if (moved) commitWidth(current);
        };

        try {
            handle.setPointerCapture(event.pointerId);
        } catch {
            // Not an active pointer (e.g. a synthetic event): moves are
            // then only tracked while over the handle.
        }
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', end);
        handle.addEventListener('pointercancel', end);
    };

    const resizeWithKeyboard = (
        event: React.KeyboardEvent<HTMLButtonElement>,
    ) => {
        const direction =
            event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (direction === 0) return;
        event.preventDefault();
        const step = event.shiftKey ? RESIZE_STEP * 4 : RESIZE_STEP;
        commitWidth(renderedWidth() + direction * step);
    };

    const outline = selected && [
        'outline-2',
        'outline-offset-2',
        'outline-ring',
    ];

    return (
        <NodeViewWrapper
            className={cn('my-2')}
            data-slot="rich-text-editor-image"
            ref={containerRef}
        >
            <div
                className={cn('group', 'max-w-full', 'relative', outline)}
                data-drag-handle=""
                ref={frameRef}
                style={{
                    aspectRatio:
                        width && height ? `${width} / ${height}` : undefined,
                    width: shownWidth ?? undefined,
                }}
            >
                {url && zoomable ? (
                    <button
                        aria-label={__('View full size')}
                        className={cn(
                            'block',
                            'cursor-pointer',
                            'focus-visible:ring-[3px]',
                            'focus-visible:ring-ring/50',
                            'outline-none',
                            'rounded-md',
                            'w-full',
                        )}
                        type="button"
                        onClick={() => setFullSize(true)}
                    >
                        <img
                            alt={alt ?? ''}
                            className={cn('h-auto', 'rounded-md', 'w-full')}
                            draggable={false}
                            height={height ?? undefined}
                            src={url}
                            title={title ?? undefined}
                            width={width ?? undefined}
                        />
                    </button>
                ) : url ? (
                    <img
                        alt={alt ?? ''}
                        className={cn('h-auto', 'rounded-md', 'w-full')}
                        draggable={false}
                        height={height ?? undefined}
                        src={url}
                        title={title ?? undefined}
                        width={width ?? undefined}
                    />
                ) : (
                    <div
                        className={cn(
                            'bg-muted',
                            'flex',
                            'gap-2',
                            'h-full',
                            'items-center',
                            'justify-center',
                            'min-h-24',
                            'rounded-md',
                            'text-muted-foreground',
                            'text-xs',
                            'w-full',
                        )}
                    >
                        {availability === 'restricted' ? (
                            <>
                                <LockIcon className={cn('size-4')} />
                                {__("You can't see this image")}
                            </>
                        ) : availability === 'deleted' ? (
                            <>
                                <ImageOffIcon className={cn('size-4')} />
                                {__('Image deleted')}
                            </>
                        ) : error ? (
                            <>
                                <ImageOffIcon className={cn('size-4')} />
                                {__('Image unavailable')}
                            </>
                        ) : (
                            <LoaderIcon
                                aria-label={__('Loading…')}
                                className={cn('animate-spin', 'size-4')}
                            />
                        )}
                    </div>
                )}
                {dragWidth !== null && (
                    <span
                        className={cn(
                            'absolute',
                            'bg-background/90',
                            'left-1',
                            'px-1.5',
                            'py-0.5',
                            'rounded-sm',
                            'text-[0.7rem]',
                            'top-1',
                        )}
                    >
                        {dragWidth} px
                    </span>
                )}
                {url && narrower && (
                    <ImageButtonTip tip={__('Expand the image')}>
                        <button
                            aria-label={__('Expand the image')}
                            className={cn(
                                'absolute',
                                'bg-background/80',
                                'cursor-pointer',
                                'focus-visible:ring-[3px]',
                                'focus-visible:ring-ring/50',
                                'hover:bg-muted',
                                'outline-none',
                                'p-1',
                                'right-2',
                                'rounded-sm',
                                'text-muted-foreground',
                                'top-2',
                                'z-10',
                            )}
                            data-slot="rich-text-editor-image-expand"
                            type="button"
                            onClick={() => setFullSize(true)}
                        >
                            <ExpandIcon
                                aria-hidden
                                className={cn('pointer-events-none', 'size-4')}
                            />
                        </button>
                    </ImageButtonTip>
                )}
                {url && (
                    <ImageLightbox
                        alt={alt}
                        height={height}
                        open={fullSize}
                        src={url}
                        title={title}
                        width={width}
                        onOpenChange={setFullSize}
                    />
                )}
                {editable && (
                    <ImageButtonTip
                        hidden={dragWidth !== null}
                        tip={__(
                            'Drag or use arrow keys to resize, double-click to restore the original size',
                        )}
                    >
                        <button
                            aria-label={__('Resize image')}
                            className={cn(
                                '-bottom-2',
                                '-right-2',
                                'absolute',
                                'bg-primary',
                                'border-2',
                                'border-background',
                                'cursor-pointer',
                                'flex',
                                'focus-visible:opacity-100',
                                'focus-visible:ring-[3px]',
                                'focus-visible:ring-ring/50',
                                'hover:opacity-100',
                                'hover:scale-110',
                                'items-center',
                                'justify-center',
                                'opacity-70',
                                'outline-none',
                                'rounded-full',
                                'shadow-md',
                                'size-6',
                                'text-primary-foreground',
                                'touch-none',
                                'transition-[opacity,transform]',
                                'z-10',

                                (selected || dragWidth !== null) &&
                                    'opacity-100',
                            )}
                            data-slot="rich-text-editor-image-resize"
                            draggable={false}
                            type="button"
                            onDoubleClick={() =>
                                updateAttributes({ displayWidth: null })
                            }
                            onDragStart={(event) => event.preventDefault()}
                            onKeyDown={resizeWithKeyboard}
                            onPointerDown={startResize}
                        >
                            <ResizeIcon
                                aria-hidden
                                className={cn(
                                    'pointer-events-none',
                                    'size-3.5',
                                )}
                            />
                        </button>
                    </ImageButtonTip>
                )}
            </div>
        </NodeViewWrapper>
    );
};

const AttachmentView = ({
    editor,
    extension,
    node,
    selected,
}: ReactNodeViewProps) => {
    const { __ } = useI18N();
    const { getFiles } = extension.options as IFileNodeOptions;
    const id = node.attrs[FILE_ATTR] as string | null;
    const name = (node.attrs.name as string | null) ?? '';
    const size = node.attrs.size as number | null;
    const mimeType = (node.attrs.mimeType as string | null) ?? '';
    const availability = useFileAvailability(id);
    const unavailable =
        availability === 'restricted' || availability === 'deleted';

    const [wanted, setWanted] = useState(false);
    const content = useContentURL(getFiles(), wanted ? id : null);
    const { download, downloading, error, open, setOpen, url } = useFileOpener(
        name,
        content,
        () => setWanted(true),
    );
    const editable = useEditorEditable(editor);
    const viewable =
        !!id && !unavailable && viewerKind(mimeType, name) !== null;

    const view = (e: React.MouseEvent<HTMLButtonElement>) => {
        // Safari doesn't on a click: the focus comes back.
        e.currentTarget.focus();
        setOpen(true);
    };
    const layout = ['flex', 'flex-1', 'gap-3', 'items-center', 'min-w-0'];
    const about = (
        <>
            <FileIcon
                className={cn('shrink-0', 'size-5', 'text-muted-foreground')}
            />
            <span className={cn('flex', 'flex-1', 'flex-col', 'min-w-0')}>
                <span className={cn('font-medium', 'text-sm', 'truncate')}>
                    {name}
                </span>
                <span
                    className={cn(
                        'text-xs',
                        error ? 'text-destructive' : 'text-muted-foreground',
                    )}
                >
                    {availability === 'restricted'
                        ? __("You can't see this file")
                        : availability === 'deleted'
                          ? __('File deleted')
                          : error
                            ? __('Download failed')
                            : size !== null && formatBytes(size)}
                </span>
            </span>
        </>
    );

    // A click on the card opens the file; while editing, it selects the card,
    // and a button opens the file.
    return (
        <NodeViewWrapper
            className={cn('my-2')}
            data-drag-handle=""
            data-slot="rich-text-editor-attachment"
        >
            <div
                className={cn(
                    'bg-muted/30',
                    'border',
                    'border-input',
                    'flex',
                    'gap-3',
                    'items-center',
                    'px-3',
                    'py-2',
                    'rounded-md',

                    selected && 'outline-2',
                    selected && 'outline-offset-2',
                    selected && 'outline-ring',
                )}
                contentEditable={false}
            >
                {viewable && !editable ? (
                    <button
                        aria-label={__('Open %s', name)}
                        className={cn(
                            'cursor-pointer',
                            'focus-visible:ring-[3px]',
                            'focus-visible:ring-ring/50',
                            'outline-none',
                            'rounded-md',
                            'text-left',

                            layout,
                        )}
                        type="button"
                        onClick={view}
                    >
                        {about}
                    </button>
                ) : (
                    <div className={cn(layout)}>{about}</div>
                )}
                {viewable && editable && (
                    <Button
                        aria-label={__('Open %s', name)}
                        size="icon-sm"
                        type="button"
                        variant="ghost"
                        onClick={view}
                    >
                        <ExpandIcon className={cn('size-4')} />
                    </Button>
                )}
                <Button
                    aria-label={__('Download')}
                    disabled={!id || downloading || unavailable}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                    onClick={download}
                >
                    {downloading ? (
                        <LoaderIcon className={cn('animate-spin', 'size-4')} />
                    ) : (
                        <DownloadIcon className={cn('size-4')} />
                    )}
                </Button>
            </div>
            {viewable && (
                <FileViewer
                    downloading={downloading}
                    error={error}
                    file={{ mimeType, name, size }}
                    open={open}
                    url={url}
                    onDownload={download}
                    onOpenChange={setOpen}
                />
            )}
        </NodeViewWrapper>
    );
};

export { AttachmentView, ImageView };
