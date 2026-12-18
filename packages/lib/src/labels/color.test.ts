import {
    LABEL_DARK_TEXT,
    LABEL_LIGHT_TEXT,
    labelTextColor,
    luminance,
} from '@busypeople/lib/labels/color';

import { describe, expect, it } from 'vitest';

describe('labelTextColor', () => {
    it('is white on dark or mid colors, the default grey included', () => {
        expect(labelTextColor('#6b7280', '#6b7280')).toBe(LABEL_LIGHT_TEXT);
        expect(labelTextColor('#7c3aed', '#dc2626')).toBe(LABEL_LIGHT_TEXT);
    });

    it('is dark when the lighter end is light', () => {
        expect(labelTextColor('#fde68a', '#fef3c7')).toBe(LABEL_DARK_TEXT);
        expect(labelTextColor('#1e3a8a', '#fef08a')).toBe(LABEL_DARK_TEXT);
    });

    it('reads short hex and falls back on what it cannot read', () => {
        expect(luminance('#fff')).toBe(1);
        expect(luminance('red')).toBeNull();
        expect(labelTextColor('nope', 'nope')).toBe(LABEL_LIGHT_TEXT);
    });
});
