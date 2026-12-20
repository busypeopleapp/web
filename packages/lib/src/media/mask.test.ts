import { keepLargeRegions, StickyStray } from '@busypeople/lib/media/mask';

import { describe, it } from 'vitest';

// A mask from rows of `#` (set) and `.`.
const mask = (...rows: string[]) =>
    Uint8Array.from(rows.join(''), (c) => (c === '#' ? 1 : 0));
const show = (m: Uint8Array, width: number) =>
    Array.from({ length: m.length / width }, (_, y) =>
        Array.from(m.slice(y * width, (y + 1) * width), (v) =>
            v ? '#' : '.',
        ).join(''),
    );

describe.concurrent('@busypeople/lib/media/mask', () => {
    it.concurrent('drops stray patches, keeps the person', ({ expect }) => {
        const input = mask(
            '#.......',
            '...###..',
            '...###..',
            '..#####.',
            '..#####.',
        );
        expect(show(keepLargeRegions(input, 8), 8)).toEqual([
            '........',
            '...###..',
            '...###..',
            '..#####.',
            '..#####.',
        ]);
    });

    it.concurrent(
        'keeps a second person, joins by edges only',
        ({ expect }) => {
            const input = mask('##....##', '##....##', '..#.....');
            // Both 2×2 blocks are as large as the largest; the diagonal pixel
            // is its own region, too small.
            expect(show(keepLargeRegions(input, 8, 0.5), 8)).toEqual([
                '##....##',
                '##....##',
                '........',
            ]);
        },
    );

    it.concurrent('handles an empty mask', ({ expect }) => {
        expect(keepLargeRegions(new Uint8Array(6), 3)).toEqual(
            new Uint8Array(6),
        );
    });
});

describe.concurrent('StickyStray', () => {
    // One cell: whether it is person, and whether it was kept.
    const check = (sticky: StickyStray, person: boolean, kept: boolean) =>
        sticky.update(
            Uint8Array.of(person ? 1 : 0),
            Uint8Array.of(kept ? 1 : 0),
        )[0];

    it.concurrent('removes a cell stray twice in a row', ({ expect }) => {
        const sticky = new StickyStray(1);
        expect(check(sticky, true, false)).toBe(0);
        expect(check(sticky, true, false)).toBe(1);
    });

    it.concurrent(
        'keeps it removed while its join to the person comes and goes',
        ({ expect }) => {
            const sticky = new StickyStray(1);
            check(sticky, true, false);
            check(sticky, true, false);
            const seen = [];
            for (let i = 0; i < 20; i++) {
                // Joined one check, two, then apart again.
                seen.push(check(sticky, true, i % 3 !== 0));
            }
            expect(seen.every((removed) => removed === 1)).toBe(true);
        },
    );

    it.concurrent(
        'lets it back after five kept checks in a row',
        ({ expect }) => {
            const sticky = new StickyStray(1);
            check(sticky, true, false);
            check(sticky, true, false);
            for (let i = 0; i < 4; i++)
                expect(check(sticky, true, true)).toBe(1);
            expect(check(sticky, true, true)).toBe(0);
        },
    );

    it.concurrent(
        'keeps a kept cell through a single stray check',
        ({ expect }) => {
            const sticky = new StickyStray(1);
            expect(check(sticky, true, true)).toBe(0);
            expect(check(sticky, true, false)).toBe(0);
            expect(check(sticky, true, true)).toBe(0);
            expect(check(sticky, true, false)).toBe(0);
        },
    );

    it.concurrent('forgets a cell background for a while', ({ expect }) => {
        const sticky = new StickyStray(1);
        check(sticky, true, false);
        check(sticky, true, false);
        // Gone briefly: still removed when it comes back.
        check(sticky, false, false);
        expect(check(sticky, true, true)).toBe(1);
        // Gone for three checks: a person there later is kept at once.
        for (let i = 0; i < 3; i++) check(sticky, false, false);
        expect(check(sticky, true, true)).toBe(0);
    });
});
