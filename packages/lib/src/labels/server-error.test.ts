import { labelFilterServerError } from '@busypeople/lib/labels/server-error';

import { describe, expect, it } from 'vitest';

const failure = (details: string[]) => ({
    response: {
        data: { details, message: 'Invalid filter', type: 'BadRequest' },
    },
});

describe('labelFilterServerError', () => {
    it('reads an invalid filter: reason and offset', () => {
        expect(
            labelFilterServerError(
                failure(['Invalid filter', 'reason:too_long', 'offset:1000']),
            ),
        ).toEqual({
            message: 'Invalid filter',
            offset: 1000,
            reason: 'too-long',
        });
    });

    it('reads an unknown category or value', () => {
        expect(
            labelFilterServerError(
                failure(['Unknown', 'category:area', 'value:nope']),
            ),
        ).toEqual({
            category: 'area',
            message: 'Invalid filter',
            value: 'nope',
        });
    });

    it('is null for other errors', () => {
        expect(labelFilterServerError(failure(['Something']))).toBeNull();
        expect(labelFilterServerError(new Error('x'))).toBeNull();
    });
});
