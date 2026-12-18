import { fitAfter } from '@busypeople/lib/geometry/fit';

import { describe, expect, it } from 'vitest';

describe('fitAfter', () => {
    it('keeps the marks that fit after the whole text, in order', () => {
        expect(fitAfter(100, 50, [14, 8, 8], 6)).toBe(3);
        expect(fitAfter(84, 50, [14, 8, 8], 6)).toBe(2);
        expect(fitAfter(83, 50, [14, 8, 8], 6)).toBe(1);
    });

    it('leaves them all out when the text alone fills the room', () => {
        expect(fitAfter(60, 58, [14, 8], 6)).toBe(0);
        expect(fitAfter(40, 58, [8], 6)).toBe(0);
        expect(fitAfter(40, 20, [], 6)).toBe(0);
    });
});
