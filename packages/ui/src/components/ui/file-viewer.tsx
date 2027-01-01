import * as React from 'react';

import { isSVG, viewerKind } from '@busypeople/lib/files/viewer';
import { formatBytes } from '@busypeople/lib/numbers/format';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { FileViewerPDF } from '@busypeople/ui/components/file-viewer-pdf';
import { FileViewerText } from '@busypeople/ui/components/file-viewer-text';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useReturnFocus from '@busypeople/ui/hooks/use-return-focus';
import { cn } from '@busypeople/ui/lib/utils';

import { Download, LoaderCircle } from 'lucide-react';

/** A file to view: what is known of it before its content. */
interface IViewedFile {
    mimeType: string;
    name: string;
    size: null | number;
}

/** Why a file doesn't show once downloaded. */
type Problem = 'broken' | 'not-text' | 'password';

interface IFileViewerProps {
    /** Its download is going on. */
    downloading?: boolean;
    /** Its content couldn't be read. */
    error: boolean;
    file: IViewedFile;
    /** Saves the file; tries to read it again after an error. */
    onDownload: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /** Its content in the page (a `blob:` URL), `null` until read. */
    url: null | string;
}

interface IContentProps {
    file: IViewedFile;
    onProblem: (problem: Problem) => void;
    onReady: (scroller?: HTMLElement) => void;
    url: string;
}

/**
 * An image; an SVG from a `data:` URL, where its scripts can't run even
 * opened in its own tab.
 */
function ImageContent({ file, onProblem, onReady, url }: IContentProps) {
    const svg = isSVG(file.mimeType, file.name);
    const [data, setData] = React.useState<null | string>(null);
    const problem = React.useEffectEvent(onProblem);
    React.useEffect(() => {
        if (!svg) return;
        let cancelled = false;
        const reader = new FileReader();
        reader.onload = () => {
            if (!cancelled) setData(reader.result as string);
        };
        fetch(url)
            .then((res) => res.blob())
            .then((blob) =>
                reader.readAsDataURL(
                    new Blob([blob], { type: 'image/svg+xml' }),
                ),
            )
            .catch(() => {
                if (!cancelled) problem('broken');
            });
        return () => {
            cancelled = true;
        };
    }, [svg, url]);
    const src = svg ? data : url;
    return (
        src && (
            <img
                alt={file.name}
                className={cn(
                    'flex-1',
                    'min-h-0',
                    'object-scale-down',
                    'p-4',
                    'w-full',
                )}
                src={src}
                onError={() => onProblem('broken')}
                onLoad={() => onReady()}
            />
        )
    );
}

/** A video or audio file, played. */
function MediaContent({
    file,
    onProblem,
    onReady,
    url,
    video,
}: IContentProps & { video: boolean }) {
    const props = {
        'aria-label': file.name,
        autoPlay: true,
        controls: true,
        onError: () => onProblem('broken'),
        onLoadedMetadata: () => onReady(),
        src: url,
    };
    return video ? (
        <video {...props} className={cn('flex-1', 'min-h-0', 'w-full')} />
    ) : (
        <audio {...props} className={cn('m-auto', 'max-w-md', 'w-full')} />
    );
}

/** What a file holds, shown by its kind, or why it can't be. */
function Content({
    children,
    error,
    file,
    url,
}: Pick<IFileViewerProps, 'error' | 'file' | 'url'> & {
    /** What to do when it doesn't show. */
    children: React.ReactNode;
}) {
    const { __ } = useI18N();
    const [problem, setProblem] = React.useState<null | Problem>(null);
    const [ready, setReady] = React.useState(false);

    if (error || problem) {
        return (
            <div
                className={cn(
                    'flex',
                    'flex-1',
                    'flex-col',
                    'gap-4',
                    'items-center',
                    'justify-center',
                    'p-6',
                    'text-center',
                )}
                role="alert"
            >
                <p>
                    {problem === 'password'
                        ? __(
                              'This PDF is protected by a password: download it to open it.',
                          )
                        : problem === 'not-text'
                          ? __('This file is not a text: it can’t be shown.')
                          : problem
                            ? __('This file is damaged: it can’t be shown.')
                            : __('This file could not be read.')}
                </p>
                {children}
            </div>
        );
    }

    const props = {
        file,
        onProblem: setProblem,
        onReady: (scroller?: HTMLElement) => {
            setReady(true);
            // The keyboard scrolls it at once, unless it went elsewhere.
            const active = document.activeElement;
            if (active?.getAttribute('role') === 'dialog') {
                scroller?.focus({ preventScroll: true });
            }
        },
    };
    const kind = viewerKind(file.mimeType, file.name);
    return (
        <div
            className={cn('flex', 'flex-1', 'flex-col', 'min-h-0', 'relative')}
        >
            {!ready && (
                <div
                    className={cn(
                        'absolute',
                        'flex',
                        'inset-0',
                        'items-center',
                        'justify-center',
                    )}
                    role="status"
                >
                    <LoaderCircle
                        aria-hidden
                        className={cn(
                            'animate-spin',
                            'motion-reduce:animate-none',
                            'size-8',
                        )}
                    />
                    <span className={cn('sr-only')}>{__('Loading…')}</span>
                </div>
            )}
            {!url ? null : kind === 'pdf' ? (
                <FileViewerPDF {...props} name={file.name} url={url} />
            ) : kind === 'image' ? (
                <ImageContent {...props} url={url} />
            ) : kind === 'audio' || kind === 'video' ? (
                <MediaContent {...props} url={url} video={kind === 'video'} />
            ) : (
                <FileViewerText
                    {...props}
                    mimeType={file.mimeType}
                    name={file.name}
                    url={url}
                />
            )}
        </div>
    );
}

/**
 * A file in the page, over it: a PDF, a text, an image, a video or audio
 * (see `viewerKind`), with a button to download it. Its content is given by
 * who opens it, read then. The focus goes back to where it was.
 */
function FileViewer({
    downloading = false,
    error,
    file,
    onDownload,
    onOpenChange,
    open,
    url,
}: IFileViewerProps) {
    const { __ } = useI18N();
    useReturnFocus(open);
    const content = React.useRef<HTMLDivElement>(null);
    const icon = downloading ? (
        <LoaderCircle
            className={cn('animate-spin', 'motion-reduce:animate-none')}
        />
    ) : (
        <Download />
    );
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-0',
                    'h-[calc(100dvh-2rem)]',
                    'max-sm:border-0',
                    'max-sm:h-dvh',
                    'max-sm:max-h-dvh',
                    'max-sm:max-w-full',
                    'max-sm:rounded-none',
                    'outline-none',
                    'overflow-hidden',
                    'p-0',
                    'sm:max-w-5xl',
                )}
                data-slot="file-viewer"
                ref={content}
                onOpenAutoFocus={(e) => {
                    // Not on the first button: on the content, once there.
                    e.preventDefault();
                    content.current?.focus();
                }}
            >
                <div
                    className={cn(
                        'border-b',
                        'flex',
                        'gap-2',
                        'items-center',
                        'pl-4',
                        'pr-12',
                        'py-2',
                    )}
                >
                    <div className={cn('flex-1', 'min-w-0')}>
                        <DialogTitle
                            className={cn(
                                'leading-normal',
                                'text-base',
                                'truncate',
                            )}
                        >
                            {file.name}
                        </DialogTitle>
                        <DialogDescription className={cn('text-xs')}>
                            {file.size === null ? '' : formatBytes(file.size)}
                        </DialogDescription>
                    </div>
                    <Button
                        aria-label={__('Download %s', file.name)}
                        disabled={downloading}
                        size="icon-sm"
                        title={__('Download')}
                        variant="ghost"
                        onClick={onDownload}
                    >
                        {icon}
                    </Button>
                </div>
                <Content error={error} file={file} url={url}>
                    <Button
                        disabled={downloading}
                        variant="outline"
                        onClick={onDownload}
                    >
                        {icon}
                        {__('Download')}
                    </Button>
                </Content>
            </DialogContent>
        </Dialog>
    );
}

export { FileViewer, type IViewedFile };
