import React from 'react';

import {
    VOICE_MAX_MS,
    voiceType,
    waveformSamples,
} from '@busypeople/lib/chats/attachments';
import {
    type DeviceProblem,
    deviceProblemOf,
} from '@busypeople/lib/chats/media-problem';
import { describeError } from '@busypeople/lib/error/describe';
import useLogger from '@busypeople/ui/hooks/logger/use';

/** Loudness is sampled this often while recording. */
const SAMPLE_MS = 100;

/** A finished recording, ready to send as a voice message. */
export interface IVoiceRecording {
    blob: Blob;
    durationMs: number;
    mimeType: string;
    /** Loudness over time: up to 256 samples from 0 to 255. */
    waveform: number[];
}

/**
 * The recorder's state: why the microphone couldn't start (`busy`,
 * `denied`, `missing`: see {@link DeviceProblem}), or `unsupported` when
 * the browser can't record.
 */
export type RecorderState =
    DeviceProblem | 'idle' | 'recording' | 'unsupported';

/** Result of {@link useVoiceRecorder}. */
interface IUseVoiceRecorder {
    /** Stops and throws the recording away. */
    cancel: () => void;
    /** Time recorded so far, in ms. */
    elapsedMs: number;
    /** Loudness sampled so far, from 0 to 1, for a live waveform. */
    levels: number[];
    /** Asks for the microphone, then records (up to 15 minutes). */
    start: () => Promise<void>;
    state: RecorderState;
    /** Stops; the recording, or `null` when nothing was recorded. */
    stop: () => Promise<IVoiceRecording | null>;
}

interface ISession {
    chunks: Blob[];
    context: AudioContext;
    levels: number[];
    mimeType: string;
    recorder: MediaRecorder;
    started: number;
    stream: MediaStream;
    timer: ReturnType<typeof setInterval>;
}

/**
 * Records a voice message from the microphone with the browser's own
 * recorder (Opus in WebM, or MP4 on Safari), measuring its duration and
 * its loudness over time (its waveform) as it goes. Stops by itself at 15
 * minutes; the microphone is released as soon as it stops.
 */
export default function useVoiceRecorder(): IUseVoiceRecorder {
    const { getLogger } = useLogger();
    const [state, setState] = React.useState<RecorderState>('idle');
    const [elapsedMs, setElapsedMs] = React.useState(0);
    const [levels, setLevels] = React.useState<number[]>([]);
    const session = React.useRef<ISession | null>(null);
    const stopRef = React.useRef<() => Promise<IVoiceRecording | null>>(() =>
        Promise.resolve(null),
    );

    // Releases the microphone and the analyser.
    const release = (s: ISession) => {
        clearInterval(s.timer);
        for (const track of s.stream.getTracks()) track.stop();
        void s.context.close().catch(() => undefined);
    };

    const start = async () => {
        if (session.current) return;
        const mimeType =
            typeof MediaRecorder === 'undefined'
                ? undefined
                : voiceType((t) => MediaRecorder.isTypeSupported(t));
        if (!mimeType || !navigator.mediaDevices?.getUserMedia) {
            setState('unsupported');
            return;
        }
        let stream: MediaStream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (err) {
            setState(deviceProblemOf(err));
            getLogger('@busypeople/ui/hooks/chats:voice').debug(
                'could not open the microphone',
                describeError(err),
            );
            return;
        }
        const context = new AudioContext();
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        context.createMediaStreamSource(stream).connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        const recorder = new MediaRecorder(stream, { mimeType });
        const current: ISession = {
            chunks: [],
            context,
            levels: [],
            mimeType,
            recorder,
            started: performance.now(),
            stream,
            timer: setInterval(() => {
                // Loudness: the root mean square of the signal, boosted so
                // speech fills the range.
                analyser.getFloatTimeDomainData(samples);
                let sum = 0;
                for (const v of samples) sum += v * v;
                const level = Math.min(1, Math.sqrt(sum / samples.length) * 4);
                current.levels.push(level);
                const elapsed = performance.now() - current.started;
                setLevels([...current.levels]);
                setElapsedMs(elapsed);
                if (elapsed >= VOICE_MAX_MS) void stopRef.current();
            }, SAMPLE_MS),
        };
        recorder.ondataavailable = (event) => {
            if (event.data.size > 0) current.chunks.push(event.data);
        };
        recorder.start(1000);
        session.current = current;
        setLevels([]);
        setElapsedMs(0);
        setState('recording');
    };

    const stop = (): Promise<IVoiceRecording | null> => {
        const current = session.current;
        if (!current) return Promise.resolve(null);
        session.current = null;
        const durationMs = Math.min(
            VOICE_MAX_MS,
            Math.round(performance.now() - current.started),
        );
        return new Promise((resolve) => {
            current.recorder.onstop = () => {
                release(current);
                setState('idle');
                const blob = new Blob(current.chunks, {
                    type: current.mimeType,
                });
                resolve(
                    blob.size > 0 && durationMs > 0
                        ? {
                              blob,
                              durationMs,
                              mimeType: current.mimeType.split(';')[0],
                              waveform: waveformSamples(current.levels),
                          }
                        : null,
                );
            };
            current.recorder.stop();
        });
    };
    React.useEffect(() => {
        stopRef.current = stop;
    });

    const cancel = () => {
        const current = session.current;
        if (!current) return;
        session.current = null;
        current.recorder.onstop = null;
        if (current.recorder.state !== 'inactive') current.recorder.stop();
        release(current);
        setState('idle');
        setLevels([]);
        setElapsedMs(0);
    };

    // Leaving while recording: the microphone is released.
    React.useEffect(
        () => () => {
            const current = session.current;
            if (!current) return;
            session.current = null;
            current.recorder.onstop = null;
            if (current.recorder.state !== 'inactive') current.recorder.stop();
            release(current);
        },
        [],
    );

    return { cancel, elapsedMs, levels, start, state, stop };
}
