import { toError } from '@busypeople/lib/error/error';
import { ResterrorsErrorTypeEnum } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/error/error', () => {
    describe.concurrent('toError()', () => {
        it.concurrent('does nothing on error', async ({ expect }) => {
            const error = new Error('Test error');
            expect(toError(error)).toBe(error);
        });

        it.concurrent('transforms a string to an error', async ({ expect }) => {
            const res = toError('Test error');
            expect(res).toBeTypeOf('object');
            expect(res).toBeInstanceOf(Error);
            expect(res.message).toBe('Test error');
        });

        it.concurrent(
            'transforms an axios service error to an Error',
            async ({ expect }) => {
                const res = toError({
                    response: {
                        data: {
                            message: 'Bad%20request',
                            type: ResterrorsErrorTypeEnum.BadRequest,
                        },
                    },
                });
                expect(res).toBeInstanceOf(Error);
                expect(res.message).toBe(
                    'Service error: Bad%20request (code: BadRequest)',
                );
            },
        );

        it.concurrent(
            'returns unknown error for unrecognised values',
            async ({ expect }) => {
                const res = toError(42);
                expect(res).toBeInstanceOf(Error);
                expect(res.message).toBe('Unknown error');
            },
        );
    });
});
