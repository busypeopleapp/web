import { sameIds } from '@busypeople/app/pages/workspace/projects/tasks/patch';

import { describe, expect, it } from 'vitest';

describe('sameIds', () => {
    it('ignores the order', () => {
        expect(sameIds(['a', 'b'], ['b', 'a'])).toBe(true);
        expect(sameIds([], [])).toBe(true);
    });

    it('tells different lists apart', () => {
        expect(sameIds(['a'], ['a', 'b'])).toBe(false);
        expect(sameIds(['a', 'b'], ['a', 'c'])).toBe(false);
    });
});
