import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import PrefixedStorage from '@busypeople/lib/storage/PrefixedStorage';

import { describe, expect, it } from 'vitest';

describe('PrefixedStorage', () => {
    it('never mixes with the same keys outside its prefix', () => {
        const whole = new MemoryStorage();
        whole.set('session', 'member');
        const part = new PrefixedStorage(whole, 'guest:', () => [
            'session',
            'guest:session',
        ]);
        expect(part.get('session')).toBeUndefined();
        expect(part.exists('session')).toBe(false);

        part.set('session', 'guest');
        expect(part.get('session')).toBe('guest');
        expect(whole.get('session')).toBe('member');
        expect(whole.get('guest:session')).toBe('guest');

        part.clear();
        expect(part.exists('session')).toBe(false);
        expect(whole.get('session')).toBe('member');

        part.set('session', 'guest');
        part.delete('session');
        expect(whole.get('session')).toBe('member');
        expect(part.exists('session')).toBe(false);
    });

    it('keeps the shared keys as they are, and never clears them', () => {
        const whole = new MemoryStorage();
        const part = new PrefixedStorage(
            whole,
            'w1:',
            () => ['ui-theme', 'w1:session'],
            (key) => key === 'ui-theme',
        );
        part.set('ui-theme', 'dark');
        part.set('session', 'one');
        expect(whole.get('ui-theme')).toBe('dark');
        expect(whole.get('w1:session')).toBe('one');
        expect(whole.get('session')).toBeUndefined();
        expect(part.get('ui-theme')).toBe('dark');
        part.clear();
        expect(whole.get('ui-theme')).toBe('dark');
        expect(part.exists('session')).toBe(false);
    });
});
