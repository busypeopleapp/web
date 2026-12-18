import { keepLargeRegions } from '@busypeople/lib/media/mask';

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
