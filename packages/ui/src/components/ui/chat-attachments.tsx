import * as React from 'react';

import { fileKind, formatClock } from '@busypeople/lib/chats/attachments';
import { viewerKind } from '@busypeople/lib/files/viewer';
import { formatBytes } from '@busypeople/lib/numbers/format';
import type { ChatsAttachmentOutput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { FileViewer } from '@busypeople/ui/components/file-viewer';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useFileOpener from '@busypeople/ui/hooks/files/use-file-opener';
import useFileURL from '@busypeople/ui/hooks/files/use-file-url';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useStorage from '@busypeople/ui/hooks/storage/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    ChevronLeft,
    ChevronRight,
    Download,
    FileIcon,
    LoaderCircle,
    Pause,
    Play,
} from 'lucide-react';

/**
 * A file of a message; in a private chat, with its key from the decrypted
 * message (its name, type, size and dimensions then come from it too).
 */
type MessageFile = ChatsAttachmentOutput & { key?: string };

/** How to read a private chat's file: its key and real type. */
function secretOf(file: MessageFile) {
    return file.key ? { key: file.key, mimeType: file.mime_type } : undefined;
}

/** Thumbnails are this wide (twice their shown size, for sharp screens). */
const THUMBNAIL_WIDTH = 480;
/** Thumbnails show within this square, in CSS pixels. */
const THUMBNAIL_BOX = 240;

/**
 * A thumbnail's shown size, from the image's: within 240×240, never
 * enlarged; 4:3 when its size is unknown.
 */
function thumbnailSize(
    width?: null | number,
    height?: null | number,
): { height: number; width: number } {
    const w = width && width > 0 ? width : 4;
    const h = height && height > 0 ? height : 3;
    const known = !!width && !!height;
    const scale = Math.min(
        THUMBNAIL_BOX / w,
        THUMBNAIL_BOX / h,
        known ? 1 : Infinity,
    );
    return {
        height: Math.max(24, Math.round(h * scale)),
        width: Math.max(24, Math.round(w * scale)),
    };
}
/** Speeds a voice message plays at, in turn. */
const SPEEDS = [1, 1.5, 2];
/** Where the chosen speed is kept, for every voice message. */
const SPEED_KEY = 'chats.voiceSpeed';
/** Voice messages on screen, told when the speed changes. */
const speedListeners = new Set<(speed: number) => void>();

/**
 * The speed voice messages play at: the user's last choice, kept in the
 * browser, the same for every voice message (those on screen follow a
 * change at once).
 */
function useVoiceSpeed(): [number, (speed: number) => void] {
    const store = useStorage();
    const [speed, setSpeed] = React.useState(() => {
        const kept = store.getOrDefault<number>(SPEED_KEY, 1);
        return SPEEDS.includes(kept) ? kept : 1;
    });
    React.useEffect(() => {
        speedListeners.add(setSpeed);
        return () => {
            speedListeners.delete(setSpeed);
        };
    }, []);
    const change = (next: number) => {
        // Kept with no expiry.
        store.set(SPEED_KEY, next, null);
        for (const listener of speedListeners) listener(next);
    };
    return [speed, change];
}

/** Loudness bars: a voice message's waveform, played up to `progress`. */
export function Waveform({
    className,
    onSeek,
    progress = 0,
    samples,
}: {
    className?: string;
    /** Moves to a share of the length (a click on the bars). */
    onSeek?: (ratio: number) => void;
    progress?: number;
    /** Loudness, from 0 to 255. */
    samples: number[];
}) {
    const bars = samples.length > 0 ? samples : [0];
    return (
        <div
            aria-hidden
            className={cn(
                'flex',
                'gap-px',
                'h-8',
                'items-center',
                // Narrow places (the call's chat): fewer pixels per bar,
                // never wider than its room.
                'min-w-0',
                'overflow-hidden',

                onSeek && 'cursor-pointer',
                className,
            )}
            data-slot="waveform"
            onClick={(e) => {
                if (!onSeek) return;
                const box = e.currentTarget.getBoundingClientRect();
                onSeek((e.clientX - box.left) / box.width);
            }}
        >
            {bars.map((sample, i) => (
                <span
                    className={cn(
                        'flex-1',
                        'min-w-px',
                        'rounded-full',
                        i / bars.length < progress
                            ? 'bg-primary'
                            : 'bg-muted-foreground/40',
                    )}
                    key={i}
                    style={{ height: `${Math.max(8, (sample / 255) * 100)}%` }}
                />
            ))}
        </div>
    );
}

/**
 * A voice message: its waveform (a click seeks), play and pause, the time,
 * and the speed. The audio downloads on first play.
 */
export function ChatVoiceMessage({
    file,
    voice,
}: {
    file: MessageFile;
    voice: { duration_ms: number; waveform?: number[] };
}) {
    const { __ } = useI18N();
    const [wanted, setWanted] = React.useState(false);
    const { error, url } = useFileURL(
        wanted ? file.id : null,
        undefined,
        secretOf(file),
    );
    const audio = React.useRef<HTMLAudioElement>(null);
    const [playing, setPlaying] = React.useState(false);
    const [time, setTime] = React.useState(0);
    const [speed, setSpeed] = useVoiceSpeed();
    const duration = voice.duration_ms;

    // The speed applies to the audio as soon as it's there, and on change.
    React.useEffect(() => {
        if (audio.current) audio.current.playbackRate = speed;
    }, [speed, /* effect dep */ url]);

    // Plays once downloaded, if asked to.
    React.useEffect(() => {
        if (url && wanted && audio.current) {
            audio.current.playbackRate = speed;
            void audio.current.play().catch(() => setPlaying(false));
        }
        // Only when the audio arrives.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url]);

    const toggle = () => {
        if (!url) {
            setWanted(true);
            setPlaying(true);
            return;
        }
        if (audio.current?.paused) {
            void audio.current.play();
        } else {
            audio.current?.pause();
        }
    };

    const seek = (ratio: number) => {
        if (!audio.current || !url) return;
        audio.current.currentTime = (ratio * duration) / 1000;
    };

    const nextSpeed = () =>
        setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]);

    return (
        <div
            className={cn(
                'bg-muted/40',
                'border',
                'flex',
                'gap-2',
                'items-center',
                'max-w-sm',
                'min-w-0',
                'mt-1',
                'px-2',
                'py-1.5',
                'rounded-full',
            )}
            data-slot="chat-voice-message"
        >
            <Button
                aria-label={playing ? __('Pause') : __('Play')}
                className={cn('rounded-full', 'shrink-0')}
                size="icon-sm"
                title={playing ? __('Pause') : __('Play')}
                onClick={toggle}
            >
                {wanted && !url && !error ? (
                    <LoaderCircle className={cn('animate-spin')} />
                ) : playing ? (
                    <Pause />
                ) : (
                    <Play />
                )}
            </Button>
            <Waveform
                className={cn('flex-1')}
                progress={time / duration}
                samples={voice.waveform ?? []}
                onSeek={seek}
            />
            <span
                className={cn(
                    'shrink-0',
                    'tabular-nums',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                {formatClock(playing || time > 0 ? time : duration)}
            </span>
            <Button
                aria-label={__('Playback speed: %s×', String(speed))}
                className={cn('shrink-0', 'tabular-nums', 'text-xs')}
                size="xs"
                title={__('Playback speed')}
                variant="ghost"
                onClick={nextSpeed}
            >
                {`${speed}×`}
            </Button>
            {error && (
                <span
                    className={cn('text-destructive', 'text-xs')}
                    role="alert"
                >
                    {__('Not available.')}
                </span>
            )}
            {url && (
                <audio
                    preload="auto"
                    ref={audio}
                    src={url}
                    onEnded={() => {
                        setPlaying(false);
                        setTime(0);
                    }}
                    onPause={() => setPlaying(false)}
                    onPlay={() => setPlaying(true)}
                    onTimeUpdate={(e) =>
                        setTime(e.currentTarget.currentTime * 1000)
                    }
                />
            )}
        </div>
    );
}

/** An image of a message: its thumbnail, opening the viewer. */
function ImageThumbnail({
    file,
    onOpen,
}: {
    file: MessageFile;
    onOpen: () => void;
}) {
    const { __ } = useI18N();
    const { error, url } = useFileURL(
        file.id,
        THUMBNAIL_WIDTH,
        secretOf(file),
        file.width,
    );
    const size = thumbnailSize(file.width, file.height);
    return (
        <button
            aria-label={__('Open %s', file.name)}
            className={cn(
                'bg-muted',
                'block',
                'cursor-zoom-in',
                'max-w-full',
                'overflow-hidden',
                'rounded-md',
                'shrink-0',
            )}
            // Its final size before the image arrives: the list measures
            // the message right, and keeps its place when the image loads.
            style={size}
            type="button"
            onClick={onOpen}
        >
            {url ? (
                <img
                    alt={file.name}
                    className={cn('h-full', 'object-cover', 'w-full')}
                    src={url}
                />
            ) : error ? (
                <FileIcon className={cn('m-auto', 'size-6')} />
            ) : (
                <Skeleton className={cn('h-full', 'w-full')} />
            )}
        </button>
    );
}

/** A message's image, full size, in the viewer. */
function FullImage({ file }: { file: MessageFile }) {
    const { url } = useFileURL(file.id, undefined, secretOf(file));
    return url ? (
        <img
            alt={file.name}
            className={cn('max-h-[75dvh]', 'mx-auto', 'object-contain')}
            src={url}
        />
    ) : (
        <LoaderCircle className={cn('animate-spin', 'm-auto', 'size-8')} />
    );
}

/** A video or audio file, played in the page once downloaded. */
function MediaFile({ file }: { file: MessageFile }) {
    const { __ } = useI18N();
    const [wanted, setWanted] = React.useState(false);
    const { error, url } = useFileURL(
        wanted ? file.id : null,
        undefined,
        secretOf(file),
    );
    const video = fileKind(file.mime_type) === 'video';
    if (!url) {
        return (
            <Button
                className={cn('max-w-sm', 'self-start')}
                disabled={wanted && !error}
                size="sm"
                variant="outline"
                onClick={() => setWanted(true)}
            >
                {wanted && !error ? (
                    <LoaderCircle className={cn('animate-spin')} />
                ) : (
                    <Play />
                )}
                <span className={cn('truncate')}>{file.name}</span>
                <span className={cn('text-muted-foreground')}>
                    {formatBytes(file.size)}
                </span>
                {error && (
                    <span className={cn('text-destructive')}>
                        {__('Not available.')}
                    </span>
                )}
            </Button>
        );
    }
    return video ? (
        <video
            autoPlay
            className={cn('max-h-80', 'max-w-md', 'rounded-md')}
            controls
            src={url}
        />
    ) : (
        <audio autoPlay className={cn('max-w-md')} controls src={url} />
    );
}

/**
 * Another file: its name and size, and a button to download it; a click
 * opens it in the viewer, when it can show it.
 */
function FileCard({ file }: { file: MessageFile }) {
    const { __ } = useI18N();
    const [wanted, setWanted] = React.useState(false);
    const content = useFileURL(
        wanted ? file.id : null,
        undefined,
        secretOf(file),
    );
    const { download, downloading, error, open, setOpen, url } = useFileOpener(
        file.name,
        content,
        () => setWanted(true),
    );
    const viewable = viewerKind(file.mime_type, file.name) !== null;
    const about = (
        <>
            <FileIcon
                className={cn('shrink-0', 'size-5', 'text-muted-foreground')}
            />
            <span className={cn('flex', 'flex-1', 'flex-col', 'min-w-0')}>
                <span className={cn('text-sm', 'truncate')}>{file.name}</span>
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    {error ? __('Not available.') : formatBytes(file.size)}
                </span>
            </span>
        </>
    );
    const layout = [
        'flex',
        'flex-1',
        'gap-2',
        'items-center',
        'min-w-0',
        'p-2',
    ];

    return (
        <div
            className={cn(
                'border',
                'flex',
                'items-center',
                'max-w-sm',
                'pr-2',
                'rounded-md',
            )}
            data-slot="chat-file"
        >
            {viewable ? (
                <button
                    aria-label={__('Open %s', file.name)}
                    className={cn(
                        'cursor-pointer',
                        'focus-visible:ring-[3px]',
                        'focus-visible:ring-ring/50',
                        'hover:bg-accent',
                        'outline-none',
                        'rounded-md',
                        'text-left',

                        layout,
                    )}
                    type="button"
                    onClick={(e) => {
                        // Safari doesn't on a click: the focus comes back.
                        e.currentTarget.focus();
                        setOpen(true);
                    }}
                >
                    {about}
                </button>
            ) : (
                <div className={cn(layout)}>{about}</div>
            )}
            <Button
                aria-label={__('Download %s', file.name)}
                disabled={downloading}
                size="icon-sm"
                title={__('Download')}
                variant="ghost"
                onClick={download}
            >
                {downloading ? (
                    <LoaderCircle className={cn('animate-spin')} />
                ) : (
                    <Download />
                )}
            </Button>
            {viewable && (
                <FileViewer
                    downloading={downloading}
                    error={error}
                    file={{
                        mimeType: file.mime_type,
                        name: file.name,
                        size: file.size,
                    }}
                    open={open}
                    url={url}
                    onDownload={download}
                    onOpenChange={setOpen}
                />
            )}
        </div>
    );
}

/**
 * A message's files: images as thumbnails (a viewer with the previous and
 * next ones), videos and audio played in the page, other files to open in
 * the viewer or to download. Content is read with the user's session.
 */
export function ChatAttachments({ files }: { files: MessageFile[] }) {
    const { __ } = useI18N();
    const images = files.filter((f) => fileKind(f.mime_type) === 'image');
    const others = files.filter((f) => fileKind(f.mime_type) !== 'image');
    const [open, setOpen] = React.useState<number | null>(null);
    const shown = open === null ? null : images[open];

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-2', 'mt-1')}
            data-slot="chat-attachments"
        >
            {images.length > 0 && (
                <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                    {images.map((file, index) => (
                        <ImageThumbnail
                            file={file}
                            key={file.id}
                            onOpen={() => setOpen(index)}
                        />
                    ))}
                </div>
            )}
            {others.map((file) =>
                fileKind(file.mime_type) === 'file' ||
                // Source files some browsers take for a video.
                viewerKind(file.mime_type, file.name) === 'text' ? (
                    <FileCard file={file} key={file.id} />
                ) : (
                    <MediaFile file={file} key={file.id} />
                ),
            )}
            <Dialog
                open={shown !== null}
                onOpenChange={(next) => {
                    if (!next) setOpen(null);
                }}
            >
                <DialogContent className={cn('sm:max-w-4xl')}>
                    <DialogTitle className={cn('truncate')}>
                        {shown?.name}
                    </DialogTitle>
                    <DialogDescription className={cn('sr-only')}>
                        {__(
                            'Image %1$d of %2$d',
                            (open ?? 0) + 1,
                            images.length,
                        )}
                    </DialogDescription>
                    {shown && <FullImage file={shown} key={shown.id} />}
                    {images.length > 1 && (
                        <div className={cn('flex', 'justify-between')}>
                            <Button
                                disabled={open === 0}
                                size="sm"
                                variant="outline"
                                onClick={() => setOpen((i) => (i ?? 0) - 1)}
                            >
                                <ChevronLeft />
                                {__('Previous')}
                            </Button>
                            <Button
                                disabled={open === images.length - 1}
                                size="sm"
                                variant="outline"
                                onClick={() => setOpen((i) => (i ?? 0) + 1)}
                            >
                                {__('Next')}
                                <ChevronRight />
                            </Button>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
