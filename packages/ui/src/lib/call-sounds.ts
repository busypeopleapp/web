/**
 * The sounds of calls, made by the browser (oscillators, nothing to
 * download or license): who joins, who leaves, and the call ending. The
 * first of each list is the default.
 */

/** A note: frequency (Hz), start and length (s), and a glide's end. */
type Note = readonly [number, number, number, number?];

interface ICallSound {
    /** How fast each note fades, in seconds (default: from its length). */
    decay?: number;
    gain: number;
    id: string;
    notes: readonly Note[];
    wave: OscillatorType;
}

/** What a sound is for. */
export type CallSoundKind = 'end' | 'join' | 'leave' | 'start';

export const CALL_SOUNDS: Record<CallSoundKind, readonly ICallSound[]> = {
    end: [
        {
            gain: 0.35,
            id: 'E1',
            notes: [
                [784, 0, 0.2],
                [659, 0.15, 0.2],
                [523, 0.3, 0.45],
            ],
            wave: 'sine',
        },
        {
            gain: 0.3,
            id: 'E2',
            notes: [
                [480, 0, 0.15],
                [480, 0.25, 0.15],
            ],
            wave: 'sine',
        },
        {
            decay: 0.6,
            gain: 0.22,
            id: 'E3',
            notes: [
                [523, 0, 1.1],
                [659, 0, 1.1],
                [784, 0, 1.1],
            ],
            wave: 'sine',
        },
        { gain: 0.3, id: 'E4', notes: [[700, 0, 0.55, 220]], wave: 'sine' },
        {
            decay: 0.15,
            gain: 0.4,
            id: 'E5',
            notes: [
                [784, 0, 0.3],
                [659, 0.12, 0.3],
                [523, 0.24, 0.5],
            ],
            wave: 'triangle',
        },
        {
            decay: 0.9,
            gain: 0.3,
            id: 'E6',
            notes: [
                [523, 0, 1.4],
                [1046, 0, 1.0],
            ],
            wave: 'sine',
        },
    ],
    join: [
        {
            gain: 0.35,
            id: 'J1',
            notes: [
                [660, 0, 0.18],
                [990, 0.12, 0.3],
            ],
            wave: 'sine',
        },
        { gain: 0.35, id: 'J2', notes: [[420, 0, 0.22, 980]], wave: 'sine' },
        {
            gain: 0.3,
            id: 'J3',
            notes: [
                [1047, 0, 0.25],
                [1319, 0.08, 0.25],
                [1568, 0.16, 0.4],
            ],
            wave: 'sine',
        },
        {
            decay: 0.12,
            gain: 0.4,
            id: 'J4',
            notes: [
                [587, 0, 0.3],
                [880, 0.1, 0.4],
            ],
            wave: 'triangle',
        },
        {
            decay: 0.5,
            gain: 0.25,
            id: 'J5',
            notes: [
                [1319, 0, 0.8],
                [1976, 0.06, 0.8],
            ],
            wave: 'sine',
        },
        {
            decay: 0.05,
            gain: 0.35,
            id: 'J6',
            notes: [
                [1200, 0, 0.12],
                [1600, 0.05, 0.12],
            ],
            wave: 'triangle',
        },
    ],
    leave: [
        {
            gain: 0.35,
            id: 'L1',
            notes: [
                [990, 0, 0.18],
                [660, 0.12, 0.3],
            ],
            wave: 'sine',
        },
        { gain: 0.35, id: 'L2', notes: [[980, 0, 0.22, 420]], wave: 'sine' },
        {
            gain: 0.3,
            id: 'L3',
            notes: [
                [1568, 0, 0.25],
                [1319, 0.08, 0.25],
                [1047, 0.16, 0.4],
            ],
            wave: 'sine',
        },
        {
            decay: 0.12,
            gain: 0.4,
            id: 'L4',
            notes: [
                [880, 0, 0.3],
                [587, 0.1, 0.4],
            ],
            wave: 'triangle',
        },
        {
            decay: 0.5,
            gain: 0.25,
            id: 'L5',
            notes: [
                [1976, 0, 0.8],
                [1319, 0.06, 0.8],
            ],
            wave: 'sine',
        },
        {
            decay: 0.06,
            gain: 0.35,
            id: 'L6',
            notes: [[520, 0, 0.15]],
            wave: 'triangle',
        },
    ],
    start: [
        {
            gain: 0.3,
            id: 'S1',
            notes: [
                [523, 0, 0.18],
                [659, 0.1, 0.18],
                [784, 0.2, 0.4],
            ],
            wave: 'sine',
        },
        { gain: 0.3, id: 'S2', notes: [[300, 0, 0.5, 700]], wave: 'sine' },
        {
            decay: 0.6,
            gain: 0.25,
            id: 'S3',
            notes: [
                [784, 0, 0.9],
                [1568, 0.08, 0.9],
            ],
            wave: 'sine',
        },
        {
            decay: 0.12,
            gain: 0.4,
            id: 'S4',
            notes: [
                [523, 0, 0.3],
                [659, 0.1, 0.3],
                [784, 0.2, 0.45],
            ],
            wave: 'triangle',
        },
        {
            gain: 0.3,
            id: 'S5',
            notes: [
                [440, 0, 0.25],
                [660, 0.18, 0.4],
            ],
            wave: 'sine',
        },
        {
            decay: 0.08,
            gain: 0.25,
            id: 'S6',
            notes: [
                [1568, 0, 0.12],
                [2093, 0.06, 0.12],
                [2637, 0.12, 0.2],
            ],
            wave: 'sine',
        },
    ],
};

/**
 * Plays a call sound (its id; an unknown one: the default) at a volume
 * (0 to 1), on a speaker (none: the default). Silent where audio can't
 * start; resolves once played.
 */
export async function playCallSound(
    kind: CallSoundKind,
    id: string,
    volume: number,
    speaker?: string,
): Promise<void> {
    if (volume <= 0 || typeof AudioContext === 'undefined') return;
    const list = CALL_SOUNDS[kind];
    const sound = list.find((s) => s.id === id) ?? list[0];
    let context: AudioContext;
    try {
        context = new AudioContext();
    } catch {
        return;
    }
    const out = context.createMediaStreamDestination();
    const now = context.currentTime + 0.02;
    let end = 0;
    for (const [frequency, start, length, glide] of sound.notes) {
        const tone = context.createOscillator();
        const gain = context.createGain();
        tone.type = sound.wave;
        tone.frequency.setValueAtTime(frequency, now + start);
        if (glide) {
            tone.frequency.exponentialRampToValueAtTime(
                glide,
                now + start + length,
            );
        }
        const decay = sound.decay ?? length * 0.6;
        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.exponentialRampToValueAtTime(
            Math.max(sound.gain * volume, 0.0002),
            now + start + 0.012,
        );
        gain.gain.setTargetAtTime(0.0001, now + start + 0.03, decay / 3);
        tone.connect(gain).connect(out);
        tone.start(now + start);
        tone.stop(now + start + length + decay);
        end = Math.max(end, start + length + decay);
    }
    // Through an element, the only way to choose the speaker.
    const audio = new Audio() as HTMLAudioElement & {
        setSinkId?: (id: string) => Promise<void>;
    };
    audio.srcObject = out.stream;
    await audio.setSinkId?.(speaker ?? '').catch(() => undefined);
    await audio.play().catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, (end + 0.1) * 1000));
    audio.pause();
    audio.srcObject = null;
    await context.close();
}
