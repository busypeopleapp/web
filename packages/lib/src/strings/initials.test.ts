import { colorIndexOf, initialsOf } from '@busypeople/lib/strings/initials';

import { describe, expect, it } from 'vitest';

describe('initialsOf', () => {
    it('takes the first and last words', () => {
        expect(initialsOf('Ada Lovelace')).toBe('AL');
        expect(initialsOf('Jean Paul Sartre')).toBe('JS');
        expect(initialsOf('  émile   zola ')).toBe('ÉZ');
    });

    it('takes one letter for a single word', () => {
        expect(initialsOf('ada')).toBe('A');
    });

    it('uses the local part of an email', () => {
        expect(initialsOf('ada.lovelace@example.com')).toBe('AL');
        expect(initialsOf('ada@example.com')).toBe('A');
    });

    it('is empty without letters', () => {
        expect(initialsOf('')).toBe('');
        expect(initialsOf('  ')).toBe('');
    });
});

describe('colorIndexOf', () => {
    it('is stable and in range', () => {
        const index = colorIndexOf('Ada Lovelace', 8);
        expect(index).toBe(colorIndexOf('Ada Lovelace', 8));
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(8);
        expect(colorIndexOf('anyone', 0)).toBe(0);
    });
});
