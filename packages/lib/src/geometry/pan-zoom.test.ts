import {
    panBy,
    PAN_ZOOM_FIT,
    wheelFactor,
    zoomAt,
} from '@busypeople/lib/geometry/pan-zoom';

import { describe, expect, it } from 'vitest';

describe('zoomAt', () => {
    it('keeps the point zoomed around in place', () => {
        const view = zoomAt(PAN_ZOOM_FIT, 2, { x: 100, y: 50 });
        expect(view).toEqual({ scale: 2, x: -100, y: -50 });
        // The drawing's point under (100, 50) is still (100, 50).
        expect(view.x + 100 * view.scale).toBe(100);
    });

    it('stays within its bounds', () => {
        expect(zoomAt(PAN_ZOOM_FIT, 100, { x: 0, y: 0 }).scale).toBe(8);
        expect(zoomAt(PAN_ZOOM_FIT, 0.01, { x: 0, y: 0 }).scale).toBe(0.25);
    });
});

describe('panBy', () => {
    it('moves the drawing', () => {
        expect(panBy(PAN_ZOOM_FIT, 10, -20)).toEqual({
            scale: 1,
            x: 10,
            y: -20,
        });
    });
});

describe('wheelFactor', () => {
    it('zooms in on a wheel up, out on a wheel down', () => {
        expect(wheelFactor(-100)).toBeGreaterThan(1);
        expect(wheelFactor(100)).toBeLessThan(1);
        expect(wheelFactor(0)).toBe(1);
    });
});
