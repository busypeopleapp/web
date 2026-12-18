import { describeError } from '@busypeople/lib/error/describe';

import { AxiosError, AxiosHeaders } from 'axios';
import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/error/describe', () => {
    describe.concurrent('describeError()', () => {
        it.concurrent('describes a plain error', ({ expect }) => {
            expect(describeError(new Error('boom'))).toEqual({
                message: 'boom',
            });
        });

        it.concurrent('stringifies a non-error value', ({ expect }) => {
            expect(describeError('nope')).toEqual({ message: 'nope' });
        });

        it.concurrent(
            'keeps the status and service error type, not the config',
            ({ expect }) => {
                const config = {
                    headers: new AxiosHeaders({ authorization: 'Bearer x' }),
                };
                const error = new AxiosError(
                    'Request failed with status code 409',
                    AxiosError.ERR_BAD_REQUEST,
                    config,
                    undefined,
                    {
                        config,
                        data: { message: 'exists', type: 'Conflict' },
                        headers: {},
                        status: 409,
                        statusText: '',
                    },
                );
                expect(describeError(error)).toEqual({
                    message: 'Request failed with status code 409',
                    status: 409,
                    type: 'Conflict',
                });
            },
        );
    });
});
