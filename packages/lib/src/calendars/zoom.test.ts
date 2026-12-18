import { fitZoom, stepZoom, ZOOM_LEVELS } from '@busypeople/lib/calendars/zoom';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/calendars/zoom', () => {
    it.concurrent('fits the hours in the room', ({ expect }) => {
        // 12 working hours in 700 px: 48 px an hour (576), not 64 (768).
        expect(fitZoom(12, 700)).toBe(48);
        // A short day zooms in, up to the largest level.
        expect(fitZoom(4, 700)).toBe(160);
        // Too little room: the smallest level.
        expect(fitZoom(24, 100)).toBe(ZOOM_LEVELS[0]);
    });

    it.concurrent('steps between levels', ({ expect }) => {
        expect(stepZoom(48, 'in')).toBe(64);
        expect(stepZoom(48, 'out')).toBe(40);
        expect(stepZoom(160, 'in')).toBeNull();
        expect(stepZoom(16, 'out')).toBeNull();
        // Between two levels: to the next one either way.
        expect(stepZoom(50, 'in')).toBe(64);
        expect(stepZoom(50, 'out')).toBe(48);
    });
});
