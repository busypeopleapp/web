import {
    positionSchema,
    positionValues,
    toPositionInput,
} from '@busypeople/app/pages/common/preferences/position-schema';

import { describe, it } from 'vitest';

describe('position form', () => {
    it.concurrent(
        'starts from the member’s position, empty for none',
        ({ expect }) => {
            expect(positionValues({ position: 'Designer' })).toEqual({
                position: 'Designer',
            });
            expect(positionValues({ position: null })).toEqual({
                position: '',
            });
        },
    );

    it.concurrent('sends it trimmed, null when emptied', ({ expect }) => {
        expect(toPositionInput({ position: '  Designer ' })).toEqual({
            position: 'Designer',
        });
        expect(toPositionInput({ position: '   ' })).toEqual({
            position: null,
        });
    });

    it.concurrent('takes 100 characters at most', ({ expect }) => {
        expect(
            positionSchema.safeParse({ position: 'a'.repeat(100) }).success,
        ).toBe(true);
        expect(
            positionSchema.safeParse({ position: 'a'.repeat(101) }).success,
        ).toBe(false);
    });
});
