import { thumbnailWidth } from '@busypeople/lib/files/thumbnails';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/files/thumbnails', () => {
    const widths = { enabled: 'true', widths: '128, 512' };

    it.concurrent('picks the smallest width that covers', ({ expect }) => {
        expect(thumbnailWidth(480, widths)).toBe(512);
        expect(thumbnailWidth(100, widths)).toBe(128);
        expect(thumbnailWidth(480, widths, 3000)).toBe(512);
    });

    it.concurrent('else the largest', ({ expect }) => {
        expect(thumbnailWidth(800, widths, 3000)).toBe(512);
    });

    it.concurrent(
        'asks for the file when there is no thumbnail',
        ({ expect }) => {
            // No wider than the pick: never scaled up.
            expect(thumbnailWidth(480, widths, 400)).toBeUndefined();
            expect(thumbnailWidth(480, widths, 512)).toBeUndefined();
            expect(
                thumbnailWidth(480, { ...widths, enabled: 'false' }),
            ).toBeUndefined();
            expect(thumbnailWidth(480, { widths: '' })).toBeUndefined();
            expect(thumbnailWidth(480, { widths: 'x, -3' })).toBeUndefined();
        },
    );
});
