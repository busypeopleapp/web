/** How strong a background blur is. */
export type BlurLevel = 1 | 2 | 3;

/**
 * What a call shows behind the user:
 * - `none`: the camera as it is;
 * - `blur`: the camera, its background blurred;
 * - `builtin`: one of the app's images, by id;
 * - `custom`: one of the workspace's custom images (`GET /chats/backgrounds`),
 *   by its file id.
 */
export type CallBackground =
    | { id: string; kind: 'builtin' }
    | { id: string; kind: 'custom' }
    | { kind: 'blur'; level: BlurLevel }
    | { kind: 'none' };

/**
 * The user's call choices on a device: its microphone, camera and speaker
 * (`undefined`: the system's default), and the background. `remember`:
 * calls start with them, without asking first.
 */
/** The sounds of calls, by id (`J1`… `L1`… `E1`…). */
export interface ICallSounds {
    /** The call is over. */
    end: string;
    /** Someone joins. */
    join: string;
    /** Someone leaves. */
    leave: string;
    /** The user starts or joins a call. */
    start: string;
}

/** Volumes, from 0 to 1. */
export interface ICallVolumes {
    /** What the user hears of the others in calls. */
    calls: number;
    /** Call sounds and the ringtone. */
    notifications: number;
}

export interface ICallSetup {
    background: CallBackground;
    camera?: string;
    /** The camera follows the face, keeping head and neck centered. */
    centered: boolean;
    microphone?: string;
    remember: boolean;
    sounds: ICallSounds;
    speaker?: string;
    volumes: ICallVolumes;
}

/** The sounds before any are chosen: the first of each list. */
const DEFAULT_CALL_SOUNDS: ICallSounds = {
    end: 'E1',
    join: 'J1',
    leave: 'L1',
    start: 'S1',
};

/** The volumes before any are set. */
export const DEFAULT_CALL_VOLUMES: ICallVolumes = {
    calls: 1,
    notifications: 0.6,
};

/** Where the choices are kept, in the browser (`localStorage`). */
export const CALL_SETUP_KEY = 'busypeople-call-setup';

/** The choices before any are made: defaults, asked at the first call. */
export const DEFAULT_CALL_SETUP: ICallSetup = {
    background: { kind: 'none' },
    centered: false,
    remember: false,
    sounds: DEFAULT_CALL_SOUNDS,
    volumes: DEFAULT_CALL_VOLUMES,
};

/** Blur radius, in pixels of a 720p frame, of each level. */
const BLUR_RADIUS: Record<BlurLevel, number> = { 1: 12, 2: 24, 3: 48 };

/**
 * The blur radius of a level, for a frame `height` pixels high (stronger on
 * larger frames, so a level looks the same whatever the camera).
 */
export function blurRadius(level: BlurLevel, height = 720): number {
    return Math.max(1, Math.round((BLUR_RADIUS[level] * height) / 720));
}

function readBackground(value: unknown): CallBackground {
    const v = value as Partial<Record<string, unknown>> | null;
    switch (v?.kind) {
        case 'blur':
            return v.level === 1 || v.level === 2 || v.level === 3
                ? { kind: 'blur', level: v.level }
                : { kind: 'none' };
        case 'builtin':
        case 'custom':
            return typeof v.id === 'string' && v.id
                ? { id: v.id, kind: v.kind }
                : { kind: 'none' };
        default:
            return { kind: 'none' };
    }
}

function readSounds(value: unknown): ICallSounds {
    const v = (value ?? {}) as Partial<Record<keyof ICallSounds, unknown>>;
    const id = (raw: unknown, fallback: string) =>
        typeof raw === 'string' && /^[A-Z]\d+$/.test(raw) ? raw : fallback;
    return {
        end: id(v.end, DEFAULT_CALL_SOUNDS.end),
        join: id(v.join, DEFAULT_CALL_SOUNDS.join),
        leave: id(v.leave, DEFAULT_CALL_SOUNDS.leave),
        start: id(v.start, DEFAULT_CALL_SOUNDS.start),
    };
}

function readVolumes(value: unknown): ICallVolumes {
    const v = (value ?? {}) as Partial<Record<keyof ICallVolumes, unknown>>;
    const level = (raw: unknown, fallback: number) =>
        typeof raw === 'number' && raw >= 0 && raw <= 1 ? raw : fallback;
    return {
        calls: level(v.calls, DEFAULT_CALL_VOLUMES.calls),
        notifications: level(
            v.notifications,
            DEFAULT_CALL_VOLUMES.notifications,
        ),
    };
}

const deviceId = (value: unknown) =>
    typeof value === 'string' && value ? value : undefined;

/**
 * The choices kept in the browser, read back; anything missing or broken
 * falls back to the defaults.
 */
export function readCallSetup(raw: null | string): ICallSetup {
    if (!raw) return DEFAULT_CALL_SETUP;
    let value: Partial<Record<string, unknown>>;
    try {
        value = JSON.parse(raw) as Partial<Record<string, unknown>>;
    } catch {
        return DEFAULT_CALL_SETUP;
    }
    if (!value || typeof value !== 'object') return DEFAULT_CALL_SETUP;
    return {
        background: readBackground(value.background),
        camera: deviceId(value.camera),
        centered: value.centered === true,
        microphone: deviceId(value.microphone),
        remember: value.remember === true,
        sounds: readSounds(value.sounds),
        speaker: deviceId(value.speaker),
        volumes: readVolumes(value.volumes),
    };
}

/** Whether a call starts at once, or asks for the choices first. */
export function shouldAskCallSetup(setup: ICallSetup): boolean {
    return !setup.remember;
}
