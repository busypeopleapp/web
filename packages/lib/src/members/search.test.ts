import { memberSearchText } from '@busypeople/lib/members/search';

import { describe, expect, it } from 'vitest';

describe('memberSearchText', () => {
    it('searches from 3 characters, trimmed', () => {
        expect(memberSearchText('  jul ')).toBe('jul');
        expect(memberSearchText('julien crou')).toBe('julien crou');
    });

    it('searches nothing while too short', () => {
        expect(memberSearchText('')).toBeUndefined();
        expect(memberSearchText(' ju ')).toBeUndefined();
    });
});
