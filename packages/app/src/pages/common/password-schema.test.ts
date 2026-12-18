import {
    changePasswordSchema,
    defaultChangePassword,
    passwordMinLength,
    recoverPasswordSchema,
} from '@busypeople/app/pages/common/password-schema';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/app/pages/common/password-schema', () => {
    it.concurrent('reads the minimum length setting', ({ expect }) => {
        expect(passwordMinLength('12')).toBe(12);
        expect(passwordMinLength(undefined)).toBe(1);
        expect(passwordMinLength('')).toBe(1);
        expect(passwordMinLength('nope')).toBe(1);
        expect(passwordMinLength('0')).toBe(1);
    });

    it.concurrent('checks a password change', ({ expect }) => {
        const schema = changePasswordSchema(8, 'mismatch');
        const ok = {
            ...defaultChangePassword,
            current_password: 'old',
            password: 'long enough',
            password_confirmation: 'long enough',
        };
        expect(schema.safeParse(ok).success).toBe(true);
        // The box is ticked by default.
        expect(schema.parse(ok).sign_out_other_sessions).toBe(true);

        const short = schema.safeParse({
            ...ok,
            password: 'short',
            password_confirmation: 'short',
        });
        expect(short.error?.issues.map((i) => i.path)).toEqual([['password']]);

        const mismatch = schema.safeParse({
            ...ok,
            password_confirmation: 'other',
        });
        expect(mismatch.error?.issues[0]).toMatchObject({
            message: 'mismatch',
            path: ['password_confirmation'],
        });

        const noCurrent = schema.safeParse({ ...ok, current_password: '' });
        expect(noCurrent.error?.issues.map((i) => i.path)).toEqual([
            ['current_password'],
        ]);
    });

    it.concurrent(
        'sets a first password without a current one',
        ({ expect }) => {
            const schema = changePasswordSchema(8, 'mismatch', false);
            expect(
                schema.safeParse({
                    ...defaultChangePassword,
                    password: 'long enough',
                    password_confirmation: 'long enough',
                }).success,
            ).toBe(true);
        },
    );

    it.concurrent('checks a password recovery', ({ expect }) => {
        const schema = recoverPasswordSchema(8, 'mismatch');
        expect(
            schema.safeParse({
                password: 'long enough',
                password_confirmation: 'long enough',
                sign_out_other_sessions: false,
            }).success,
        ).toBe(true);
        expect(
            schema.safeParse({
                password: 'short',
                password_confirmation: 'short',
                sign_out_other_sessions: true,
            }).success,
        ).toBe(false);
    });
});
