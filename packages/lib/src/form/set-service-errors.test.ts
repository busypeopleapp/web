import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { ResterrorsErrorTypeEnum } from '@busypeople/server/client/api';

import { describe, it, vi } from 'vitest';

function axiosError(data: unknown) {
    return { response: { data } };
}

function mockForm() {
    return { setError: vi.fn() } as unknown as Parameters<
        typeof setServiceErrors
    >[0];
}

describe.concurrent('@busypeople/lib/form/set-service-errors', () => {
    describe.concurrent('setServiceErrors()', () => {
        it.concurrent(
            'puts field errors under their form path',
            ({ expect }) => {
                const form = mockForm();
                const error = axiosError({
                    fields: { due_date: ['invalid date'], name: ['too long'] },
                    message: 'Bad request',
                    type: ResterrorsErrorTypeEnum.BadRequest,
                });

                setServiceErrors(form, error, {
                    fields: { due_date: 'dueDate' },
                });

                expect(form.setError).toHaveBeenCalledWith('dueDate', {
                    message: 'invalid date',
                });
                expect(form.setError).toHaveBeenCalledWith('name', {
                    message: 'too long',
                });
            },
        );

        it.concurrent('puts a conflict on the given field', ({ expect }) => {
            const form = mockForm();
            const error = axiosError({
                message: 'Conflict',
                type: ResterrorsErrorTypeEnum.Conflict,
            });

            setServiceErrors(form, error, {
                conflict: { field: 'name', message: 'Already taken.' },
            });

            expect(form.setError).toHaveBeenCalledTimes(1);
            expect(form.setError).toHaveBeenCalledWith('name', {
                message: 'Already taken.',
            });
        });

        it.concurrent(
            'keeps other errors on the form with a conflict option',
            ({ expect }) => {
                const form = mockForm();
                const error = axiosError({
                    message: 'Bad request',
                    type: ResterrorsErrorTypeEnum.BadRequest,
                });

                setServiceErrors(form, error, {
                    conflict: { field: 'name', message: 'Already taken.' },
                });

                expect(form.setError).toHaveBeenCalledWith('root', {
                    message: 'Bad request',
                });
            },
        );

        it.concurrent(
            'keeps a conflict on the form without the option',
            ({ expect }) => {
                const form = mockForm();
                const error = axiosError({
                    message: 'Conflict',
                    type: ResterrorsErrorTypeEnum.Conflict,
                });

                setServiceErrors(form, error);

                expect(form.setError).toHaveBeenCalledWith('root', {
                    message: 'Conflict',
                });
            },
        );

        it.concurrent('sets root error from message', ({ expect }) => {
            const form = mockForm();
            const error = axiosError({
                message: 'Bad request',
                type: ResterrorsErrorTypeEnum.BadRequest,
            });

            setServiceErrors(form, error);

            expect(form.setError).toHaveBeenCalledWith('root', {
                message: 'Bad request',
            });
        });

        it.concurrent('appends details to root error message', ({ expect }) => {
            const form = mockForm();
            const error = axiosError({
                details: ['Detail one.', 'Detail two.'],
                message: 'Server error',
                type: ResterrorsErrorTypeEnum.Server,
            });

            setServiceErrors(form, error);

            expect(form.setError).toHaveBeenCalledWith('root', {
                message: 'Server error\nDetail one.\nDetail two.',
            });
        });

        it.concurrent('sets per-field errors from fields map', ({ expect }) => {
            const form = mockForm();
            const error = axiosError({
                fields: {
                    email: ['Email is required.', 'Invalid format.'],
                    password: ['Too short.'],
                },
                message: 'Validation failed',
                type: ResterrorsErrorTypeEnum.InvalidRequest,
            });

            setServiceErrors(form, error);

            expect(form.setError).toHaveBeenCalledWith('email', {
                message: 'Email is required., Invalid format.',
            });
            expect(form.setError).toHaveBeenCalledWith('password', {
                message: 'Too short.',
            });
        });

        it.concurrent('sets root and field errors together', ({ expect }) => {
            const form = mockForm();
            const error = axiosError({
                fields: { email: ['Required.'] },
                message: 'Validation failed',
                type: ResterrorsErrorTypeEnum.InvalidRequest,
            });

            const result = setServiceErrors(form, error);

            expect(result).to.be.true;
            expect(form.setError).toHaveBeenCalledTimes(2);
            expect(form.setError).toHaveBeenCalledWith('root', {
                message: 'Validation failed',
            });
            expect(form.setError).toHaveBeenCalledWith('email', {
                message: 'Required.',
            });
        });

        it.concurrent('ignores empty details array', ({ expect }) => {
            const form = mockForm();
            const error = axiosError({
                details: [],
                message: 'Error',
                type: ResterrorsErrorTypeEnum.Server,
            });

            setServiceErrors(form, error);

            expect(form.setError).toHaveBeenCalledWith('root', {
                message: 'Error',
            });
        });

        it.concurrent('returns false for non-service errors', ({ expect }) => {
            const form = mockForm();

            expect(setServiceErrors(form, new Error('fail'))).to.be.false;
            expect(setServiceErrors(form, null)).to.be.false;
            expect(setServiceErrors(form, 'string')).to.be.false;
            expect(form.setError).not.toHaveBeenCalled();
        });
    });
});
