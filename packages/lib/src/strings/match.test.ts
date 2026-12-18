import { markWords, matchWords } from '@busypeople/lib/strings/match';

import { describe, expect, it } from 'vitest';

describe('matchWords', () => {
    it('matches everything on an empty query, nothing marked', () => {
        expect(matchWords('Sprint plan', '  ')).toEqual([
            { match: false, text: 'Sprint plan' },
        ]);
    });

    it('marks each word, case and accents aside', () => {
        expect(matchWords('Réunion d’été', 'ETE reu')).toEqual([
            { match: true, text: 'Réu' },
            { match: false, text: 'nion d’' },
            { match: true, text: 'été' },
        ]);
    });

    it('marks every occurrence', () => {
        expect(matchWords('a plan, a plan', 'plan')).toEqual([
            { match: false, text: 'a ' },
            { match: true, text: 'plan' },
            { match: false, text: ', a ' },
            { match: true, text: 'plan' },
        ]);
    });

    it('is null when a word is missing', () => {
        expect(matchWords('Sprint plan', 'plan retro')).toBeNull();
    });
});

describe('markWords', () => {
    it('marks the words a field holds, the others left to other fields', () => {
        // "julien crou": the first name holds one word, the last name the other.
        expect(markWords('Julien', 'julien crou')).toEqual([
            { match: true, text: 'Julien' },
        ]);
        expect(markWords('Crouzet', 'julien crou')).toEqual([
            { match: true, text: 'Crou' },
            { match: false, text: 'zet' },
        ]);
    });

    it('leaves a field holding none of the words unmarked', () => {
        expect(markWords('contact@example.com', 'julien')).toEqual([
            { match: false, text: 'contact@example.com' },
        ]);
    });

    it('ignores case and accents', () => {
        expect(markWords('Jérôme', 'JEROME')).toEqual([
            { match: true, text: 'Jérôme' },
        ]);
    });

    it('splits words on whitespace only, as the server does', () => {
        // One word with its @: the address only, not "contact" alone.
        expect(markWords('contact@julien.fr', 'contact@jul')).toEqual([
            { match: true, text: 'contact@jul' },
            { match: false, text: 'ien.fr' },
        ]);
        expect(markWords('contact julien', 'contact@jul')).toEqual([
            { match: false, text: 'contact julien' },
        ]);
    });
});
