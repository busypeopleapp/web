import {
    easeFraming,
    frameFace,
    FULL_FRAME,
    framingRect,
    MAX_ZOOM,
} from '@busypeople/lib/media/framing';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/media/framing', () => {
    it.concurrent(
        'frames head and neck, the face above the middle',
        ({ expect }) => {
            // A face a sixth of the height, a bit left: zoomed 1.8, the face
            // at 40% from the top of what is shown.
            const f = frameFace({ height: 1 / 6, width: 0.1, x: 0.3, y: 0.3 });
            expect(f.zoom).toBeCloseTo(1.8);
            expect(f.x).toBeCloseTo(0.35);
            const shown = 1 / f.zoom;
            const faceY = 0.3 + 1 / 12;
            expect((faceY - (f.y - shown / 2)) / shown).toBeCloseTo(0.4);
        },
    );

    it.concurrent('never zooms out, nor past the limit', ({ expect }) => {
        expect(
            frameFace({ height: 0.6, width: 0.3, x: 0.35, y: 0.2 }).zoom,
        ).toBe(1);
        expect(
            frameFace({ height: 0.02, width: 0.02, x: 0.5, y: 0.5 }).zoom,
        ).toBe(MAX_ZOOM);
    });

    it.concurrent('stays within the frame', ({ expect }) => {
        // A face in the top-left corner: shown from the corner, not past it.
        const f = frameFace({ height: 0.15, width: 0.1, x: 0, y: 0 });
        const rect = framingRect(f, 1280, 720);
        expect(rect.x).toBeCloseTo(0);
        expect(rect.y).toBeCloseTo(0);
        expect(rect.width).toBeCloseTo(1280 / f.zoom);
    });

    it.concurrent('eases toward the target, still when close', ({ expect }) => {
        const target = { x: 0.6, y: 0.5, zoom: 1.5 };
        const next = easeFraming(FULL_FRAME, target);
        expect(next.x).toBeGreaterThan(0.5);
        expect(next.x).toBeLessThan(0.6);
        const near = { ...next, x: next.x + 0.01 };
        expect(easeFraming(next, near)).toBe(next);
    });

    it.concurrent('shows the whole frame unzoomed', ({ expect }) => {
        expect(framingRect(FULL_FRAME, 1280, 720)).toEqual({
            height: 720,
            width: 1280,
            x: 0,
            y: 0,
        });
    });
});
