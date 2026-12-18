import {
    identitySchema,
    identityValues,
    toIdentityInput,
} from '@busypeople/app/pages/common/preferences/identity-schema';

import { describe, expect, it } from 'vitest';

const values = {
    first_name: 'Ada',
    last_name: 'Lovelace',
    middle_name: '',
    nickname: '',
    title: 'Mme',
};

describe('identity schema', () => {
    it('needs a first and last name', () => {
        expect(identitySchema.safeParse(values).success).toBe(true);
        expect(
            identitySchema.safeParse({ ...values, last_name: '  ' }).success,
        ).toBe(false);
    });

    it('keeps to the server lengths', () => {
        expect(
            identitySchema.safeParse({ ...values, title: 'Monseigneur' })
                .success,
        ).toBe(false);
    });

    it('reads a member and writes trimmed names, empty ones cleared', () => {
        expect(identityValues({ first_name: 'Ada' })).toEqual({
            first_name: 'Ada',
            last_name: '',
            middle_name: '',
            nickname: '',
            title: '',
        });
        expect(
            toIdentityInput({ ...values, first_name: ' Ada ', nickname: ' ' }),
        ).toEqual({
            first_name: 'Ada',
            last_name: 'Lovelace',
            middle_name: '',
            nickname: '',
            title: 'Mme',
        });
    });

    it('takes the server’s lengths: 8, 128, 128, 128 and 64 characters', () => {
        const limits = {
            first_name: 128,
            last_name: 128,
            middle_name: 128,
            nickname: 64,
            title: 8,
        } as const;
        for (const [field, max] of Object.entries(limits)) {
            expect(
                identitySchema.safeParse({
                    ...values,
                    [field]: 'a'.repeat(max),
                }).success,
            ).toBe(true);
            expect(
                identitySchema.safeParse({
                    ...values,
                    [field]: 'a'.repeat(max + 1),
                }).success,
            ).toBe(false);
        }
    });

    it('leaves out the civility and nickname the workspace doesn’t use', () => {
        const input = toIdentityInput(
            { ...values, nickname: 'ada', title: 'Mme' },
            { civility: false, nicknames: false },
        );
        expect(input).not.toHaveProperty('title');
        expect(input).not.toHaveProperty('nickname');
        expect(input).toMatchObject({
            first_name: 'Ada',
            last_name: 'Lovelace',
        });
    });
});
