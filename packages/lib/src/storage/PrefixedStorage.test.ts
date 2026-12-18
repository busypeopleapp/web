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
});
