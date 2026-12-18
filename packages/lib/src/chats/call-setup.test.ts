import {
    blurRadius,
    DEFAULT_CALL_SETUP,
    readCallSetup,
    shouldAskCallSetup,
} from '@busypeople/lib/chats/call-setup';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/chats/call-setup', () => {
    it.concurrent('reads the kept choices back', ({ expect }) => {
        const setup = readCallSetup(
            JSON.stringify({
                background: { kind: 'blur', level: 2 },
                camera: 'cam-2',
                centered: true,
                microphone: 'mic-1',
                remember: true,
                sounds: { end: 'E3', join: 'nope', leave: 'L2' },
                speaker: '',
                volumes: { calls: 0.5, notifications: 7 },
            }),
        );
        expect(setup).toEqual({
            background: { kind: 'blur', level: 2 },
            camera: 'cam-2',
            centered: true,
            microphone: 'mic-1',
            remember: true,
            sounds: { end: 'E3', join: 'J1', leave: 'L2', start: 'S1' },
            speaker: undefined,
            volumes: { calls: 0.5, notifications: 0.6 },
        });
        expect(shouldAskCallSetup(setup)).toBe(false);
    });

    it.concurrent('falls back to the defaults', ({ expect }) => {
        expect(readCallSetup(null)).toBe(DEFAULT_CALL_SETUP);
        expect(readCallSetup('{broken')).toBe(DEFAULT_CALL_SETUP);
        expect(readCallSetup('42')).toBe(DEFAULT_CALL_SETUP);
        expect(
            readCallSetup(
                JSON.stringify({ background: { kind: 'blur', level: 7 } }),
            ).background,
        ).toEqual({ kind: 'none' });
        expect(
            readCallSetup(JSON.stringify({ background: { kind: 'custom' } }))
                .background,
        ).toEqual({ kind: 'none' });
        expect(shouldAskCallSetup(DEFAULT_CALL_SETUP)).toBe(true);
    });

    it.concurrent('scales the blur with the frame', ({ expect }) => {
        expect(blurRadius(1)).toBe(12);
        expect(blurRadius(3)).toBe(48);
        expect(blurRadius(2, 360)).toBe(12);
        expect(blurRadius(1, 10)).toBe(1);
    });
});
