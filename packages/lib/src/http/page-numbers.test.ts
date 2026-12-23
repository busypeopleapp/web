import { pageNumbers } from '@busypeople/lib/http/page-numbers';

import { describe, it } from 'vitest';

describe('page numbers', () => {
    it('gives them all when there are few', ({ expect }) => {
        expect(pageNumbers(1, 0)).toEqual([]);
        expect(pageNumbers(1, 1)).toEqual([1]);
        expect(pageNumbers(3, 5)).toEqual([1, 2, 3, 4, 5]);
    });

    it('leaves out those far from the current one', ({ expect }) => {
        expect(pageNumbers(1, 10)).toEqual([1, 2, null, 10]);
        expect(pageNumbers(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
        expect(pageNumbers(10, 10)).toEqual([1, null, 9, 10]);
    });

    it('never leaves out a single one', ({ expect }) => {
        expect(pageNumbers(4, 10)).toEqual([1, 2, 3, 4, 5, null, 10]);
        expect(pageNumbers(7, 10)).toEqual([1, null, 6, 7, 8, 9, 10]);
    });
});
