import {
    excerptParts,
    highlightWords,
    searchable,
} from '@busypeople/lib/documents/search';

import { describe, expect, it } from 'vitest';

describe('excerptParts', () => {
    it('cuts the matches out', () => {
        expect(
            excerptParts('Call \u0002Bob\u0003 at \u0002noon\u0003.'),
        ).toEqual([
            { match: false, text: 'Call ' },
            { match: true, text: 'Bob' },
            { match: false, text: ' at ' },
            { match: true, text: 'noon' },
            { match: false, text: '.' },
        ]);
    });

    it('keeps markup as text, never as HTML', () => {
        expect(excerptParts('<b>\u0002x\u0003</b>')).toEqual([
            { match: false, text: '<b>' },
            { match: true, text: 'x' },
            { match: false, text: '</b>' },
        ]);
    });

    it('is empty for an empty excerpt (the name matched)', () => {
        expect(excerptParts('')).toEqual([]);
    });
});

describe('searchable', () => {
    it('needs 2 letters or digits', () => {
        expect(searchable('a')).toBe(false);
        expect(searchable('!! ?')).toBe(false);
        expect(searchable('ét')).toBe(true);
        expect(searchable('42')).toBe(true);
    });
});

describe('highlightWords', () => {
    it('marks the start of each word found, case aside', () => {
        expect(highlightWords('Test renommé', 'test')).toEqual([
            { match: true, text: 'Test' },
            { match: false, text: ' renommé' },
        ]);
        expect(highlightWords('Testing plan', 'te pl')).toEqual([
            { match: true, text: 'Te' },
            { match: false, text: 'sting ' },
            { match: true, text: 'pl' },
            { match: false, text: 'an' },
        ]);
    });

    it('marks words starting with it only, accents counting', () => {
        expect(highlightWords('Contest été', 'test ete')).toEqual([
            { match: false, text: 'Contest été' },
        ]);
    });
});
