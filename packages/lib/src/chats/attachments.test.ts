import {
    fileKind,
    formatClock,
    uploadFailure,
    voiceType,
    waveformSamples,
} from '@busypeople/lib/chats/attachments';

import { describe, it } from 'vitest';

describe('attachments', () => {
    it.concurrent('tells how a file shows', ({ expect }) => {
        expect(fileKind('image/png')).toBe('image');
        // An image without a thumbnail is a plain file.
        expect(fileKind('image/svg+xml')).toBe('file');
        expect(fileKind('video/mp4')).toBe('video');
        expect(fileKind('audio/webm')).toBe('audio');
        expect(fileKind('application/pdf')).toBe('file');
    });

    it.concurrent('formats a clock', ({ expect }) => {
        expect(formatClock(0)).toBe('0:00');
        expect(formatClock(7_900)).toBe('0:07');
        expect(formatClock(272_000)).toBe('4:32');
        expect(formatClock(3_723_000)).toBe('1:02:03');
    });

    it.concurrent('reduces a waveform to 256 samples', ({ expect }) => {
        expect(waveformSamples([])).toEqual([]);
        expect(waveformSamples([0, 0])).toEqual([0, 0]);
        expect(waveformSamples([0.1, 0.2, 0.4])).toEqual([64, 128, 255]);
        const long = Array.from({ length: 1000 }, (_, i) => i / 999);
        const samples = waveformSamples(long);
        expect(samples).toHaveLength(256);
        expect(samples.at(-1)).toBe(255);
        expect(samples.every((s) => s >= 0 && s <= 255)).toBe(true);
    });

    it.concurrent('tells why an upload failed', ({ expect }) => {
        const http = (status: number, type?: string) => ({
            response: {
                data: type ? { message: 'm', type } : undefined,
                status,
            },
        });
        expect(uploadFailure(http(413))).toBe('too-large');
        expect(uploadFailure(http(415))).toBe('type');
        expect(uploadFailure(http(403, 'PlanQuota'))).toBe('quota');
        expect(uploadFailure(http(503, 'NoStorage'))).toBe('no-storage');
        expect(uploadFailure(http(503))).toBe('failed');
        expect(uploadFailure(http(500))).toBe('failed');
        expect(uploadFailure(new Error('offline'))).toBe('failed');
    });

    it.concurrent('picks a recording format', ({ expect }) => {
        expect(voiceType((t) => t === 'audio/mp4')).toBe('audio/mp4');
        expect(voiceType(() => true)).toBe('audio/webm;codecs=opus');
        expect(voiceType(() => false)).toBeUndefined();
    });
});
