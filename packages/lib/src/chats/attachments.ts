import {
    getServiceErrorCode,
    isNoStorageError,
} from '@busypeople/lib/error/service.error';

/** How a file shows in a message. */
export type FileKind = 'audio' | 'file' | 'image' | 'video';

/** Images shown inline (the types the server makes thumbnails of). */
const INLINE_IMAGES = new Set([
    'image/avif',
    'image/gif',
    'image/jpeg',
    'image/png',
    'image/webp',
]);

/** Longest voice message, in ms (the server's limit, 15 minutes). */
export const VOICE_MAX_MS = 15 * 60_000;

/** Samples a voice message's waveform has at most (the server's). */
const WAVEFORM_SAMPLES = 256;

/**
 * Audio formats to record voice messages in, best first: Opus in WebM
 * (Chrome, Firefox), MP4 (Safari), then whatever else plays back.
 */
const VOICE_TYPES = [
    'audio/webm;codecs=opus',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/webm',
];

/**
 * Why adding a file to a message failed:
 * - `too-large`: past the workspace's upload size;
 * - `type`: a type the workspace refuses;
 * - `quota`: the workspace's storage is full;
 * - `no-storage`: the workspace has no storage;
 * - `failed`: anything else (the network…).
 */
export type UploadFailure =
    'failed' | 'no-storage' | 'quota' | 'too-large' | 'type';

/** How a file of this media type shows in a message. */
export function fileKind(mimeType: string): FileKind {
    if (INLINE_IMAGES.has(mimeType)) return 'image';
    if (mimeType.startsWith('video/')) return 'video';
    if (mimeType.startsWith('audio/')) return 'audio';
    return 'file';
}

/** A duration as a clock: `0:07`, `4:32`, `1:02:03`. */
export function formatClock(ms: number): string {
    const total = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = String(total % 60).padStart(2, '0');
    return hours > 0
        ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
        : `${minutes}:${seconds}`;
}

/**
 * A voice message's waveform from the loudness sampled while recording
 * (0 to 1): averaged down to 256 samples at most, scaled so the loudest is
 * 255.
 */
export function waveformSamples(levels: number[]): number[] {
    if (levels.length === 0) return [];
    const count = Math.min(levels.length, WAVEFORM_SAMPLES);
    const buckets: number[] = [];
    for (let i = 0; i < count; i++) {
        const from = Math.floor((i * levels.length) / count);
        const to = Math.max(
            from + 1,
            Math.floor(((i + 1) * levels.length) / count),
        );
        const slice = levels.slice(from, to);
        buckets.push(slice.reduce((sum, v) => sum + v, 0) / slice.length);
    }
    const loudest = Math.max(...buckets);
    if (loudest <= 0) return buckets.map(() => 0);
    return buckets.map((v) => Math.round((v / loudest) * 255));
}

/** Tells why registering or uploading a file failed. */
export function uploadFailure(error: unknown): UploadFailure {
    const status = (error as { response?: { status?: number } } | null)
        ?.response?.status;
    if (status === 413) return 'too-large';
    if (status === 415) return 'type';
    if (status === 403 && getServiceErrorCode(error) === 'PlanQuota') {
        return 'quota';
    }
    if (isNoStorageError(error)) return 'no-storage';
    return 'failed';
}

/** The audio format to record voice messages in, `undefined` if none. */
export function voiceType(
    supported: (type: string) => boolean,
): string | undefined {
    return VOICE_TYPES.find(supported);
}
