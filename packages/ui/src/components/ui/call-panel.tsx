import * as React from 'react';

import {
    type IDeviceProblems,
    NO_DEVICE_PROBLEMS,
} from '@busypeople/lib/chats/media-problem';
import { SELF_TILE } from '@busypeople/lib/chats/sfu';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import type { MediaProblem } from '@busypeople/ui/hooks/calls/context';
import useDeviceProblemText from '@busypeople/ui/hooks/calls/use-device-problem-text';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Maximize,
    Maximize2,
    Mic,
    MessageSquare,
    MicOff,
    Minimize2,
    Move,
    PhoneOff,
    ScreenShare,
    ScreenShareOff,
    Video,
    VideoOff,
    Volume2,
    X,
} from 'lucide-react';

/** Where the panel sits. */
type Corner = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';
const CORNERS: Corner[] = [
    'bottom-right',
    'bottom-left',
    'top-left',
    'top-right',
];
const CORNER_CLASSES: Record<Corner, string> = {
    'bottom-left': cn('bottom-4', 'left-4'),
    'bottom-right': cn('bottom-4', 'right-4'),
    'top-left': cn('left-4', 'top-20'),
    'top-right': cn('right-4', 'top-20'),
};

/** Someone else in the call, as the panel shows them. */
export interface ICallPerson {
    /** Their avatar, for a tile without camera. */
    avatar: React.ReactNode;
    /** From outside the workspace, and said so. */
    external?: boolean;
    /** `user/device`. */
    key: string;
    /** Their name, said on their tile. */
    name: string;
    /** Their shared screen rather than them: shown whole. */
    screen?: boolean;
    /** Speaking now. */
    speaking: boolean;
    /** Their audio and camera (none: in the call, no media). */
    stream?: MediaStream;
    /** Their camera is on. */
    video: boolean;
}

/** Someone's audio, playing (never shown). */
function PersonAudio({
    onBlocked,
    speaker,
    stream,
    volume,
}: {
    /** The browser plays nothing before the user asks. Kept the same. */
    onBlocked: () => void;
    speaker?: string;
    stream: MediaStream;
    volume: number;
}) {
    const audio = React.useRef<HTMLAudioElement>(null);
    React.useEffect(() => {
        if (!audio.current) return;
        audio.current.srcObject = stream;
        audio.current.play().catch((err: unknown) => {
            // Others: replaced or gone before it could play.
            if ((err as Error | null)?.name === 'NotAllowedError') onBlocked();
        });
    }, [onBlocked, stream]);
    React.useEffect(() => {
        if (audio.current) audio.current.volume = volume;
    }, [volume]);
    // On the speaker picked, where the browser can (the default else).
    React.useEffect(() => {
        const el = audio.current as
            | (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> })
            | null;
        void el?.setSinkId?.(speaker ?? '').catch(() => undefined);
    }, [speaker]);
    return <audio autoPlay hidden ref={audio} />;
}

/**
 * How big a tile is: `thumb` (a square in the small panel), `large` (the
 * small panel's featured one), `stage` (the big window's featured one,
 * filling it), `strip` (the big window's others, in a row).
 */
type TileSize = 'large' | 'stage' | 'strip' | 'thumb';

const TILE_SIZES: Record<TileSize, string> = {
    large: cn('aspect-video', 'w-full'),
    stage: cn('h-full', 'w-full'),
    strip: cn('aspect-video', 'shrink-0', 'w-40'),
    thumb: cn('aspect-square', 'w-14'),
};

/** Who a tile of the big window is, over it. */
function TileName({ children }: { children: React.ReactNode }) {
    return (
        <span
            className={cn(
                'absolute',
                'bg-black/60',
                'bottom-1',
                'left-1',
                'max-w-[calc(100%-0.5rem)]',
                'px-1.5',
                'rounded',
                'text-white',
                'text-xs',
                'truncate',
            )}
        >
            {children}
        </span>
    );
}

/** Someone's tile: their camera, else their avatar; outlined while speaking. */
function PersonTile({
    onClick,
    person,
    size,
}: {
    onClick?: () => void;
    person: ICallPerson;
    size: TileSize;
}) {
    const { __ } = useI18N();
    const video = React.useRef<HTMLVideoElement>(null);
    React.useEffect(() => {
        if (video.current) video.current.srcObject = person.stream ?? null;
    }, [person.stream, person.video]);
    const label = person.external
        ? __('%s (external)', person.name)
        : person.name;
    const whole = person.screen || size === 'stage' || size === 'large';
    const tile = (
        <button
            aria-label={label}
            className={cn(
                'bg-muted',
                'flex',
                'items-center',
                'justify-center',
                'overflow-hidden',
                'relative',
                'ring-offset-1',
                'ring-offset-background',
                'rounded-md',

                person.speaking && 'ring-2',
                person.speaking && 'ring-primary',
                TILE_SIZES[size],
            )}
            title={label}
            type="button"
            onClick={onClick}
        >
            {person.video && person.stream ? (
                // Its sound plays apart (PersonAudio).
                <video
                    autoPlay
                    className={cn(
                        'h-full',
                        'w-full',

                        // Whole on black when large (a screen, a camera in
                        // the big window); a face filling a small tile.
                        whole ? 'bg-black' : null,
                        whole ? 'object-contain' : 'object-cover',
                    )}
                    muted
                    playsInline
                    ref={video}
                />
            ) : (
                person.avatar
            )}
            {/* In the big window, who it is. */}
            {(size === 'stage' || size === 'strip') && (
                <TileName>{label}</TileName>
            )}
        </button>
    );
    // A large screen: full screen, to read it.
    if ((size !== 'large' && size !== 'stage') || !person.screen) return tile;
    return (
        <div className={cn('relative', size === 'stage' && 'h-full')}>
            {tile}
            <Button
                aria-label={__('Full screen')}
                // Away from one's own camera, at the bottom right of the
                // stage; over it if the window is too short for both.
                className={cn('absolute', 'right-1', 'top-1', 'z-10')}
                size="icon-sm"
                title={__('Full screen')}
                type="button"
                variant="secondary"
                onClick={() => void video.current?.requestFullscreen()}
            >
                <Maximize />
            </Button>
        </div>
    );
}

interface ICallPanelProps {
    /**
     * The integrations' bots in the call, apart from people, and what they
     * ask the user.
     */
    bots?: React.ReactNode;
    camera: boolean;
    /** The chat's name, opening it. */
    chat: React.ReactNode;
    /** More controls next to the camera's (devices, background). */
    controls?: React.ReactNode;
    /**
     * Why the camera or the microphone couldn't start, said naming it;
     * its button stays on hand to try again.
     */
    deviceProblems?: IDeviceProblems;
    /** Private chats: their calls aren't end-to-end encrypted. */
    encryptedChat: boolean;
    /** The large tile's person, by key. */
    featured?: null | string;
    /**
     * `floating`: over the app, in a corner or as a big window. `page`:
     * the whole of its container, always big.
     */
    layout?: 'floating' | 'page';
    /** This tab's camera and microphone. */
    local: MediaStream | null;
    microphone: boolean;
    /** A short word on the call, for a few seconds (the screen taken…). */
    note?: null | string;
    /** Ends it for everyone; absent when the user may not. */
    onEnd?: () => void;
    onLeave: () => void;
    /** Pins someone's tile large (`null` unpins). */
    onPin?: (key: null | string) => void;
    onToggleCamera: () => void;
    onToggleMicrophone: () => void;
    /** Shares this screen or stops; absent when it can't (see `screen`). */
    onToggleScreen?: () => void;
    /** Who else is in the call: their media and how to show them. */
    people: ICallPerson[];
    /** Why media isn't flowing, said as such. */
    problem: MediaProblem | null;
    /** The media connection dropped: getting back. */
    reconnecting?: boolean;
    /** The user's own avatar: their tile when alone, without camera. */
    selfAvatar?: React.ReactNode;
    /** This tab shares its screen. */
    sharing?: boolean;
    /**
     * The call's chat (its thread), beside the video in the big window,
     * shown or hidden; absent: no chat there.
     */
    side?: React.ReactNode;
    /** Messages in the call's chat, on its button in the small panel. */
    sideCount?: number;
    /** The speaker everyone is heard on (none: the default). */
    speaker?: string;
    /** When the call started (ISO 8601), for its timer. */
    startedAt: string;
    video: boolean;
    /** How loud everyone is heard, 0 to 1. */
    volume?: number;
}

// The call's length so far: "4:05", "1:02:30".
function elapsed(from: string, now: number): string {
    const seconds = Math.max(0, Math.floor((now - Date.parse(from)) / 1000));
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = String(seconds % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/**
 * The call the user is in, floating over the app as they move around:
 * who's there, how long it's been, their own camera, the microphone and
 * camera switches, leaving, and ending it for everyone. It moves from
 * corner to corner. Or the page itself, when the call is all there is.
 */
export function CallPanel({
    bots,
    camera,
    chat,
    controls,
    deviceProblems = NO_DEVICE_PROBLEMS,
    encryptedChat,
    featured = null,
    layout = 'floating',
    local,
    microphone,
    note = null,
    onEnd,
    onLeave,
    onPin,
    onToggleCamera,
    onToggleMicrophone,
    onToggleScreen,
    people,
    problem,
    reconnecting = false,
    selfAvatar,
    sharing = false,
    side,
    sideCount = 0,
    speaker,
    startedAt,
    video,
    volume = 1,
}: ICallPanelProps) {
    const { __, __n } = useI18N();
    const [corner, setCorner] = React.useState<Corner>('bottom-right');
    // The big window, over the app (like a meeting app's), or the small
    // panel in a corner.
    const [enlarged, setEnlarged] = React.useState(false);
    const page = layout === 'page';
    const expanded = page || enlarged;
    // The chat beside the video (big window only), open by default there.
    const [chatOpen, setChatOpen] = React.useState(true);
    const chatShown = expanded && chatOpen && !!side;
    React.useEffect(() => {
        if (!enlarged) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            // Typing (in the call's chat): Escape is the field's own.
            const target = e.target as HTMLElement | null;
            if (
                target?.isContentEditable ||
                target?.closest('input, textarea, [role="dialog"]')
            ) {
                return;
            }
            setEnlarged(false);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [enlarged]);
    const panel = React.useRef<HTMLElement>(null);
    const [soundBlocked, setSoundBlocked] = React.useState(false);
    const onBlocked = React.useCallback(() => setSoundBlocked(true), []);
    const turnOnSound = () => {
        const audios = panel.current?.querySelectorAll('audio') ?? [];
        Promise.all([...audios].map((a) => a.play())).then(
            () => setSoundBlocked(false),
            // Still refused: the button stays.
            () => undefined,
        );
    };
    const [now, setNow] = React.useState(() => Date.now());
    const preview = React.useRef<HTMLVideoElement>(null);

    React.useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    // The camera as sent: another device or a background is another track.
    const sentVideo = local?.getVideoTracks()[0];
    // Nobody else yet (a bot isn't someone): the stage shows the user.
    const alone = people.length === 0;
    // The user's own camera large: pinned, or alone (big window only).
    const selfLarge =
        expanded &&
        (featured === SELF_TILE || alone) &&
        video &&
        camera &&
        !!local;
    React.useEffect(() => {
        if (preview.current) {
            preview.current.srcObject = sentVideo
                ? new MediaStream([sentVideo])
                : null;
        }
        // `camera`: the preview shows again when it's turned back on.
    }, [
        sentVideo,
        /* effect dep */ camera,
        /* effect dep */ expanded,
        /* effect dep */ selfLarge,
    ]);

    const deviceProblemText = useDeviceProblemText()(deviceProblems);
    const problemText =
        problem === 'unavailable'
            ? __(
                  'This call has no audio or video: the media server is not set up.',
              )
            : problem === 'failed'
              ? __(
                    'Audio and video could not connect. Leave the call and join it again.',
                )
              : null;
    const large = people.find((p) => p.key === featured && p.video);

    return (
        <section
            aria-label={__('Call')}
            className={cn(
                'bg-background',
                'flex',
                'flex-col',
                'gap-3',
                'p-3',

                page
                    ? cn('h-full', 'w-full')
                    : cn('border', 'fixed', 'shadow-lg', 'z-50'),
                page
                    ? null
                    : expanded
                      ? cn('inset-0', 'sm:inset-4', 'sm:rounded-lg')
                      : cn(
                            'max-h-[calc(100dvh-2rem)]',
                            'max-w-[calc(100vw-2rem)]',
                            'overflow-y-auto',
                            'rounded-lg',
                            'w-80',

                            CORNER_CLASSES[corner],
                        ),
            )}
            data-expanded={expanded || undefined}
            data-slot="call-panel"
            ref={panel}
        >
            <div className={cn('flex', 'gap-2', 'items-center')}>
                <div className={cn('flex-1', 'min-w-0')}>
                    <div className={cn('font-medium', 'text-sm', 'truncate')}>
                        {chat}
                    </div>
                    <time
                        className={cn(
                            'tabular-nums',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {elapsed(startedAt, now)}
                    </time>
                </div>
                {!expanded && side && (
                    // The call's chat: the big window, with it open.
                    <Button
                        aria-label={
                            sideCount
                                ? __n(
                                      'Open the call chat (%d message)',
                                      'Open the call chat (%d messages)',
                                      sideCount,
                                      sideCount,
                                  )
                                : __('Open the call chat')
                        }
                        className={cn('relative')}
                        size="icon-sm"
                        title={__('Open the call chat')}
                        type="button"
                        variant="ghost"
                        onClick={() => {
                            setChatOpen(true);
                            setEnlarged(true);
                        }}
                    >
                        <MessageSquare />
                        {sideCount > 0 && (
                            <span
                                aria-hidden
                                className={cn(
                                    '-right-1',
                                    '-top-1',
                                    'absolute',
                                    'bg-primary',
                                    'font-medium',
                                    'leading-4',
                                    'min-w-4',
                                    'px-1',
                                    'rounded-full',
                                    'text-[10px]',
                                    'text-center',
                                    'text-primary-foreground',
                                )}
                            >
                                {sideCount > 99 ? '99+' : sideCount}
                            </span>
                        )}
                    </Button>
                )}
                {!expanded && (
                    <Button
                        aria-label={__('Move to another corner')}
                        size="icon-sm"
                        title={__('Move to another corner')}
                        type="button"
                        variant="ghost"
                        onClick={() =>
                            setCorner(
                                (c) =>
                                    CORNERS[
                                        (CORNERS.indexOf(c) + 1) %
                                            CORNERS.length
                                    ],
                            )
                        }
                    >
                        <Move />
                    </Button>
                )}
                {expanded && side && (
                    <Button
                        aria-label={
                            chatOpen ? __('Hide the chat') : __('Show the chat')
                        }
                        aria-pressed={chatOpen}
                        size="icon-sm"
                        title={
                            chatOpen ? __('Hide the chat') : __('Show the chat')
                        }
                        type="button"
                        variant={chatOpen ? 'secondary' : 'ghost'}
                        onClick={() => setChatOpen((o) => !o)}
                    >
                        <MessageSquare />
                    </Button>
                )}
                {!page && (
                    <Button
                        aria-label={
                            expanded
                                ? __('Shrink the call')
                                : __('Expand the call')
                        }
                        aria-pressed={expanded}
                        size="icon-sm"
                        title={
                            expanded
                                ? __('Shrink the call')
                                : __('Expand the call')
                        }
                        type="button"
                        variant="ghost"
                        onClick={() => setEnlarged((e) => !e)}
                    >
                        {expanded ? <Minimize2 /> : <Maximize2 />}
                    </Button>
                )}
            </div>
            {expanded ? (
                // On a phone, the video on top and the chat below it;
                // side by side on a wider screen.
                <div
                    className={cn(
                        'flex',
                        'flex-1',
                        'flex-col',
                        'gap-3',
                        'min-h-0',
                        'sm:flex-row',
                    )}
                >
                    <div
                        className={cn(
                            'flex',
                            'flex-1',
                            'flex-col',
                            'gap-3',
                            'min-h-0',
                            'min-w-0',

                            chatShown && cn('max-h-[40%]', 'sm:max-h-none'),
                        )}
                    >
                        {/* The featured one filling the stage, else everyone
                        in a grid; this tab's camera in a corner. */}
                        <div className={cn('flex-1', 'min-h-0', 'relative')}>
                            {selfLarge ? (
                                // Picked again: unpinned.
                                <button
                                    aria-label={__('You')}
                                    className={cn(
                                        'bg-black',
                                        'h-full',
                                        'overflow-hidden',
                                        'rounded-md',
                                        'w-full',
                                    )}
                                    title={__('You')}
                                    type="button"
                                    onClick={() => onPin?.(null)}
                                >
                                    <video
                                        autoPlay
                                        className={cn(
                                            '-scale-x-100',
                                            'h-full',
                                            'object-contain',
                                            'w-full',
                                        )}
                                        muted
                                        playsInline
                                        ref={preview}
                                    />
                                </button>
                            ) : large ? (
                                <PersonTile
                                    person={large}
                                    size="stage"
                                    onClick={() => onPin?.(null)}
                                />
                            ) : alone ? (
                                <div
                                    aria-label={__('You')}
                                    className={cn(
                                        'bg-muted',
                                        'flex',
                                        'h-full',
                                        'items-center',
                                        'justify-center',
                                        'relative',
                                        'rounded-md',
                                    )}
                                    role="group"
                                >
                                    {selfAvatar}
                                    <TileName>{__('You')}</TileName>
                                </div>
                            ) : (
                                <div
                                    className={cn(
                                        'content-center',
                                        'gap-2',
                                        'grid',
                                        'grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))]',
                                        'h-full',
                                        'overflow-y-auto',
                                    )}
                                >
                                    {people.map((p) => (
                                        <PersonTile
                                            key={p.key}
                                            person={p}
                                            size="large"
                                            onClick={() => onPin?.(p.key)}
                                        />
                                    ))}
                                </div>
                            )}
                            {video && camera && local && !selfLarge && (
                                // Picked: the user's own camera large.
                                <button
                                    aria-label={__('You')}
                                    className={cn(
                                        'absolute',
                                        'aspect-video',
                                        'bg-black',
                                        'border',
                                        'bottom-2',
                                        'overflow-hidden',
                                        'right-2',
                                        'rounded-md',
                                        'shadow-md',
                                        'sm:w-48',
                                        'w-32',
                                    )}
                                    title={__('You')}
                                    type="button"
                                    onClick={() => onPin?.(SELF_TILE)}
                                >
                                    <video
                                        autoPlay
                                        className={cn(
                                            '-scale-x-100',
                                            'h-full',
                                            'object-cover',
                                            'w-full',
                                        )}
                                        muted
                                        playsInline
                                        ref={preview}
                                    />
                                </button>
                            )}
                        </div>
                        {((large && people.length > 1) ||
                            (selfLarge && people.length > 0)) && (
                            <div
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'overflow-x-auto',
                                    'shrink-0',
                                )}
                            >
                                {people
                                    .filter((p) => p !== large)
                                    .map((p) => (
                                        <PersonTile
                                            key={p.key}
                                            person={p}
                                            size="strip"
                                            onClick={() => onPin?.(p.key)}
                                        />
                                    ))}
                            </div>
                        )}
                    </div>
                    {chatShown && (
                        <aside
                            aria-label={__('Call chat')}
                            className={cn(
                                'border-t',
                                'flex',
                                'flex-1',
                                'flex-col',
                                'min-h-0',
                                'min-w-0',
                                'overflow-hidden',
                                'pt-3',
                                'sm:border-l',
                                'sm:border-t-0',
                                'sm:flex-none',
                                'sm:pl-3',
                                'sm:pt-0',
                                'sm:w-96',
                                'w-full',
                            )}
                            data-slot="call-chat"
                        >
                            <h2
                                className={cn(
                                    'font-semibold',
                                    'mb-2',
                                    'text-sm',
                                )}
                            >
                                {__('Chat')}
                            </h2>
                            {side}
                        </aside>
                    )}
                </div>
            ) : (
                <>
                    {video && camera && local && (
                        <video
                            autoPlay
                            className={cn(
                                '-scale-x-100',
                                'aspect-video',
                                'bg-black',
                                'rounded-md',
                                'w-full',
                            )}
                            muted
                            playsInline
                            ref={preview}
                        />
                    )}
                    {large && (
                        <PersonTile
                            person={large}
                            size="large"
                            onClick={() => onPin?.(null)}
                        />
                    )}
                    <div className={cn('flex', 'flex-wrap', 'gap-1')}>
                        {people
                            .filter((p) => p !== large)
                            .map((p) => (
                                <PersonTile
                                    key={p.key}
                                    person={p}
                                    size="thumb"
                                    onClick={() => onPin?.(p.key)}
                                />
                            ))}
                    </div>
                </>
            )}
            {people.map(
                (p) =>
                    p.stream &&
                    !p.screen && (
                        <PersonAudio
                            key={p.key}
                            speaker={speaker}
                            stream={p.stream}
                            volume={volume}
                            onBlocked={onBlocked}
                        />
                    ),
            )}
            {soundBlocked && (
                <Alert>
                    <AlertDescription
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                            'justify-between',
                            'text-xs',
                        )}
                    >
                        {__('Your browser blocks the sound of the call.')}
                        <Button size="sm" type="button" onClick={turnOnSound}>
                            <Volume2 />
                            {__('Turn on sound')}
                        </Button>
                    </AlertDescription>
                </Alert>
            )}
            {sharing && (
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__('You are sharing your screen.')}
                </p>
            )}
            {note && (
                <p
                    aria-live="polite"
                    className={cn('text-muted-foreground', 'text-xs')}
                >
                    {note}
                </p>
            )}
            {reconnecting && (
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__('Reconnecting…')}
                </p>
            )}
            {problemText && (
                <Alert>
                    <AlertDescription className={cn('text-xs')}>
                        {problemText}
                    </AlertDescription>
                </Alert>
            )}
            {deviceProblemText && (
                <Alert>
                    <AlertDescription className={cn('text-xs')}>
                        {deviceProblemText}
                    </AlertDescription>
                </Alert>
            )}
            {encryptedChat && (
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__(
                        'Calls are encrypted to the server, not end to end, unlike this chat’s messages.',
                    )}
                </p>
            )}
            {bots}
            <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                <Button
                    aria-label={
                        microphone
                            ? __('Mute the microphone')
                            : __('Unmute the microphone')
                    }
                    aria-pressed={!microphone}
                    disabled={
                        !local?.getAudioTracks().length &&
                        !deviceProblems.microphone
                    }
                    size="icon"
                    type="button"
                    variant={microphone ? 'outline' : 'secondary'}
                    onClick={onToggleMicrophone}
                >
                    {microphone ? <Mic /> : <MicOff />}
                </Button>
                {video && (
                    <Button
                        aria-label={
                            camera
                                ? __('Turn the camera off')
                                : __('Turn the camera on')
                        }
                        aria-pressed={!camera}
                        disabled={
                            !local?.getVideoTracks().length &&
                            !deviceProblems.camera
                        }
                        size="icon"
                        type="button"
                        variant={camera ? 'outline' : 'secondary'}
                        onClick={onToggleCamera}
                    >
                        {camera ? <Video /> : <VideoOff />}
                    </Button>
                )}
                {controls}
                {video && onToggleScreen && (
                    <Button
                        aria-label={
                            sharing
                                ? __('Stop sharing your screen')
                                : __('Share your screen')
                        }
                        aria-pressed={sharing}
                        size="icon"
                        title={
                            sharing
                                ? __('Stop sharing your screen')
                                : __('Share your screen')
                        }
                        type="button"
                        variant={sharing ? 'secondary' : 'outline'}
                        onClick={onToggleScreen}
                    >
                        {sharing ? <ScreenShareOff /> : <ScreenShare />}
                    </Button>
                )}
                <span className={cn('flex-1')} />
                {onEnd && (
                    <Button
                        confirmOnClick={{
                            message: __('Everyone leaves the call.'),
                            title: __('End the call for everyone?'),
                        }}
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={onEnd}
                    >
                        <X />
                        {__('End for everyone')}
                    </Button>
                )}
                <Button
                    size="sm"
                    type="button"
                    variant="destructive"
                    onClick={onLeave}
                >
                    <PhoneOff />
                    {__('Leave')}
                </Button>
            </div>
        </section>
    );
}
