import * as React from 'react';

import { formatClock, VOICE_MAX_MS } from '@busypeople/lib/chats/attachments';
import { Button } from '@busypeople/ui/components/button';
import { Waveform } from '@busypeople/ui/components/chat-attachments';
import type {
    IVoiceRecording,
    RecorderState,
} from '@busypeople/ui/hooks/chats/use-voice-recorder';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    LoaderCircle,
    Mic,
    Pause,
    Play,
    SendHorizontal,
    Square,
    Trash2,
} from 'lucide-react';

/** The live waveform shows this many latest samples. */
const LIVE_SAMPLES = 60;

const barClass = cn(
    'border',
    'flex',
    'flex-1',
    'gap-2',
    'h-10',
    'items-center',
    'min-w-0',
    'px-2',
    'rounded-md',
);

interface IChatVoiceRecorderProps {
    /** Time recorded so far, in ms. */
    elapsedMs: number;
    /** Loudness sampled so far, from 0 to 1. */
    levels: number[];
    /** Stops and throws the recording away. */
    onCancel: () => void;
    /** Stops, to listen to it before sending. */
    onStop: () => void;
}

/**
 * The bar shown while recording a voice message: the time (and the
 * 15-minute limit), a live waveform, and buttons to throw it away or stop
 * (to listen to it before sending).
 */
function ChatVoiceRecorder({
    elapsedMs,
    levels,
    onCancel,
    onStop,
}: IChatVoiceRecorderProps) {
    const { __ } = useI18N();
    const live = levels
        .slice(-LIVE_SAMPLES)
        .map((level) => Math.round(level * 255));

    return (
        <div
            aria-live="polite"
            className={barClass}
            data-slot="chat-voice-recorder"
        >
            <span
                aria-hidden
                className={cn(
                    'animate-pulse',
                    'bg-destructive',
                    'rounded-full',
                    'shrink-0',
                    'size-2.5',
                )}
            />
            <span className={cn('sr-only')}>{__('Recording')}</span>
            <span className={cn('shrink-0', 'tabular-nums', 'text-sm')}>
                {formatClock(elapsedMs)}
                <span className={cn('text-muted-foreground')}>
                    {` / ${formatClock(VOICE_MAX_MS)}`}
                </span>
            </span>
            <Waveform className={cn('flex-1', 'h-6')} samples={live} />
            <Button
                aria-label={__('Throw away the recording')}
                size="icon-sm"
                title={__('Throw away the recording')}
                type="button"
                variant="ghost"
                onClick={onCancel}
            >
                <Trash2 />
            </Button>
            <Button
                aria-label={__('Stop recording')}
                size="icon-sm"
                title={__('Stop recording')}
                type="button"
                variant="destructive"
                onClick={onStop}
            >
                <Square />
            </Button>
        </div>
    );
}

interface IChatVoiceReviewProps {
    /** It can't be sent for now; it stays, to send later. */
    disabled?: boolean;
    /** Throws the recording away. */
    onDiscard: () => void;
    /** Throws it away and records again. */
    onRecordAgain: () => void;
    /** Sends it; rejects on failure. */
    onSend: () => Promise<void>;
    recording: IVoiceRecording;
}

/**
 * A recorded voice message, before sending: played from the browser (its
 * waveform, play and pause, the time), then thrown away, recorded again, or
 * sent.
 */
function ChatVoiceReview({
    disabled,
    onDiscard,
    onRecordAgain,
    onSend,
    recording,
}: IChatVoiceReviewProps) {
    const { __ } = useI18N();
    const audio = React.useRef<HTMLAudioElement>(null);
    const [playing, setPlaying] = React.useState(false);
    const [time, setTime] = React.useState(0);
    const [sending, setSending] = React.useState(false);
    const [url, setUrl] = React.useState<null | string>(null);
    const duration = recording.durationMs;

    // The recording, playable from memory while reviewed.
    React.useEffect(() => {
        const local = URL.createObjectURL(recording.blob);
        setUrl(local);
        return () => URL.revokeObjectURL(local);
    }, [recording.blob]);

    const toggle = () => {
        if (!audio.current) return;
        if (audio.current.paused) {
            void audio.current.play();
        } else {
            audio.current.pause();
        }
    };

    return (
        <div className={barClass} data-slot="chat-voice-review">
            <Button
                aria-label={playing ? __('Pause') : __('Listen')}
                className={cn('rounded-full', 'shrink-0')}
                disabled={!url}
                size="icon-sm"
                title={playing ? __('Pause') : __('Listen')}
                type="button"
                onClick={toggle}
            >
                {playing ? <Pause /> : <Play />}
            </Button>
            <Waveform
                className={cn('flex-1', 'h-6')}
                progress={time / duration}
                samples={recording.waveform}
                onSeek={(ratio) => {
                    if (audio.current) {
                        audio.current.currentTime = (ratio * duration) / 1000;
                    }
                }}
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
                aria-label={__('Throw away the recording')}
                disabled={sending}
                size="icon-sm"
                title={__('Throw away the recording')}
                type="button"
                variant="ghost"
                onClick={onDiscard}
            >
                <Trash2 />
            </Button>
            <Button
                aria-label={__('Record again')}
                disabled={sending}
                size="icon-sm"
                title={__('Record again')}
                type="button"
                variant="ghost"
                onClick={onRecordAgain}
            >
                <Mic />
            </Button>
            <Button
                aria-label={__('Send the voice message')}
                disabled={disabled || sending}
                size="icon-sm"
                title={__('Send the voice message')}
                type="button"
                onClick={() => {
                    audio.current?.pause();
                    setSending(true);
                    onSend().finally(() => setSending(false));
                }}
            >
                {sending ? (
                    <LoaderCircle className={cn('animate-spin')} />
                ) : (
                    <SendHorizontal />
                )}
            </Button>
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

/** Why recording can't start (the microphone refused…), if it can't. */
function RecorderProblem({ state }: { state: RecorderState }) {
    const { __ } = useI18N();
    let text: null | string = null;
    switch (state) {
        case 'busy':
            text = __(
                'Your microphone can’t start: another app may be using it. Close that app, or restart your browser, then try again.',
            );
            break;
        case 'denied':
            text = __(
                'Your microphone is blocked. Allow it in your browser’s site settings, and in your system’s privacy settings.',
            );
            break;
        case 'missing':
            text = __('No microphone was found.');
            break;
        case 'unsupported':
            text = __('This browser can’t record audio.');
            break;
    }
    if (!text) return null;
    return (
        <p className={cn('text-destructive', 'text-xs')} role="alert">
            {text}
        </p>
    );
}

export { ChatVoiceRecorder, ChatVoiceReview, RecorderProblem };
