import { diffWords } from '@busypeople/lib/strings/diff';

import { describe, expect, it } from 'vitest';

describe('diffWords', () => {
    it('keeps what stayed, marks what came and went', () => {
        expect(
            diffWords('call the client today', 'call the boss today'),
        ).toEqual([
            { kind: 'same', text: 'call the ' },
            { kind: 'removed', text: 'client ' },
            { kind: 'added', text: 'boss ' },
            { kind: 'same', text: 'today' },
        ]);
    });

    it('handles a text written or cleared', () => {
        expect(diffWords('', 'New text')).toEqual([
            { kind: 'added', text: 'New text' },
        ]);
        expect(diffWords('Old', '')).toEqual([
            { kind: 'removed', text: 'Old' },
        ]);
    });

    it('says nothing changed when nothing did', () => {
        expect(diffWords('Same words', 'Same words')).toEqual([
            { kind: 'same', text: 'Same words' },
        ]);
    });
});
