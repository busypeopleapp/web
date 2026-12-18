import {
    canEditBoard,
    canShareBoard,
} from '@busypeople/app/pages/workspace/projects/boards/permissions';

import { describe, expect, it } from 'vitest';

describe('canEditBoard', () => {
    it('lets the owner edit', () => {
        expect(canEditBoard({ owner: 'u1' }, 'u1', false)).toBe(true);
    });

    it('refuses other members, admins included, while there is an owner', () => {
        expect(canEditBoard({ owner: 'u1' }, 'u2', false)).toBe(false);
        expect(canEditBoard({ owner: 'u1' }, 'u2', true)).toBe(false);
    });

    it('lets admins edit a board without owner', () => {
        expect(canEditBoard({}, 'u2', true)).toBe(true);
        expect(canEditBoard({ owner: null }, 'u2', true)).toBe(true);
        expect(canEditBoard({}, 'u2', false)).toBe(false);
    });
});

describe('canShareBoard', () => {
    it('is for admins only', () => {
        expect(canShareBoard(true)).toBe(true);
        expect(canShareBoard(false)).toBe(false);
    });
});
