import { parseNumber, writeNumber } from '@busypeople/lib/numbers/parse';

import { describe, it } from 'vitest';

describe('parseNumber', () => {
    it.concurrent('reads what a person writes', ({ expect }) => {
        expect(parseNumber('1234.5', 'en-US')).toBe(1234.5);
        expect(parseNumber('1,234.5', 'en-US')).toBe(1234.5);
        expect(parseNumber('1 234,5', 'fr-FR')).toBe(1234.5);
        expect(parseNumber('1\u202f234,5', 'fr-FR')).toBe(1234.5);
        expect(parseNumber('0.5', 'fr-FR')).toBe(0.5);
        expect(parseNumber('1.234,5', 'de-DE')).toBe(1234.5);
        expect(parseNumber('-3', 'en-US')).toBe(-3);
        expect(parseNumber('.5', 'en-US')).toBe(0.5);
    });

    it.concurrent('refuses the rest', ({ expect }) => {
        for (const text of ['', '-', 'abc', '1e5', '1.2.3', '0x10', '12 €']) {
            expect(parseNumber(text, 'en-US')).toBeNull();
        }
    });
});

describe('writeNumber', () => {
    it.concurrent('writes what can be read again', ({ expect }) => {
        expect(writeNumber(1234.5, 'fr-FR')).toBe('1234,5');
        expect(writeNumber(0.1, 'en-US')).toBe('0.1');
        expect(parseNumber(writeNumber(-1234.56, 'fr-FR'), 'fr-FR')).toBe(
            -1234.56,
        );
    });
});
