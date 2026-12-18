import { epochKey, parseEpochKey } from '@busypeople/lib/e2ee/epoch-key';

import { describe, expect, it } from 'vitest';

describe('epochKey', () => {
    it('keeps the first generation by epoch alone', () => {
        expect(epochKey(0, 4)).toBe('4');
    });

    it('prefixes later generations', () => {
        expect(epochKey(2, 0)).toBe('2:0');
    });
});

describe('parseEpochKey', () => {
    it('reads both forms back', () => {
        expect(parseEpochKey('4')).toEqual({ epoch: 4, generation: 0 });
        expect(parseEpochKey('2:0')).toEqual({ epoch: 0, generation: 2 });
    });

    it('refuses anything else', () => {
        expect(parseEpochKey('a')).toBeNull();
        expect(parseEpochKey('1:2:3')).toBeNull();
        expect(parseEpochKey('')).toBeNull();
    });
});
