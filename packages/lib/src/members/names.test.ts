import {
    displayName,
    fullName,
    memberPosition,
} from '@busypeople/lib/members/names';

import { describe, expect, it } from 'vitest';

describe('person names', () => {
    it('writes the civility, first, middle and last names in order', () => {
        expect(
            fullName({
                first_name: 'Ada',
                last_name: 'Lovelace',
                middle_name: 'Augusta',
                title: 'Mme',
            }),
        ).toBe('Mme Ada Augusta Lovelace');
        expect(fullName({ first_name: 'Ada', title: ' ' })).toBe('Ada');
        expect(fullName({})).toBe('');
    });

    it('calls a person by their nickname first', () => {
        expect(displayName({ first_name: 'Ada', nickname: 'Countess' })).toBe(
            'Countess',
        );
        expect(displayName({ first_name: 'Ada', title: 'Mme' })).toBe(
            'Mme Ada',
        );
    });

    it('reads a member’s position, trimmed, empty when not set', () => {
        expect(memberPosition({ position: ' Designer ' })).toBe('Designer');
        expect(memberPosition({ position: null })).toBe('');
        expect(memberPosition({})).toBe('');
    });
});
