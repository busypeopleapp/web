import {
    isApplePlatform,
    shortcutModifier,
} from '@busypeople/lib/keyboard/platform';

import { describe, expect, it } from 'vitest';

describe('shortcut modifier', () => {
    it('is ⌘ on Apple devices', () => {
        expect(isApplePlatform('MacIntel')).toBe(true);
        expect(shortcutModifier('iPhone')).toBe('⌘');
    });

    it('is Ctrl elsewhere', () => {
        expect(isApplePlatform('Win32')).toBe(false);
        expect(shortcutModifier('Linux x86_64')).toBe('Ctrl');
    });
});
