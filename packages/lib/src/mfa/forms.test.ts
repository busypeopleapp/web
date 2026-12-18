import {
    mfaCodeSchema,
    reauthCodeSchema,
    reauthPasswordSchema,
    securityKeyNameSchema,
    totpConfirmSchema,
} from '@busypeople/lib/mfa/forms';

import { describe, it } from 'vitest';

describe.concurrent('MFA form schemas', () => {
    it.concurrent('drops the spaces of a code', ({ expect }) => {
        expect(
            mfaCodeSchema.parse({ code: ' 123 456 ', trust_browser: true }),
        ).toEqual({ code: '123456', trust_browser: true });
        expect(reauthCodeSchema.parse({ code: 'abcde-fghij' })).toEqual({
            code: 'abcde-fghij',
        });
    });

    it.concurrent('refuses an empty or too long code', ({ expect }) => {
        expect(
            mfaCodeSchema.safeParse({ code: '   ', trust_browser: false })
                .success,
        ).toBe(false);
        expect(
            totpConfirmSchema.safeParse({ code: '1'.repeat(17), name: '' })
                .success,
        ).toBe(false);
    });

    it.concurrent('needs a password to confirm with it', ({ expect }) => {
        expect(reauthPasswordSchema.safeParse({ password: '' }).success).toBe(
            false,
        );
        expect(reauthPasswordSchema.safeParse({ password: 'x' }).success).toBe(
            true,
        );
    });

    it.concurrent('trims a factor’s name, empty allowed', ({ expect }) => {
        expect(securityKeyNameSchema.parse({ name: '  YubiKey ' })).toEqual({
            name: 'YubiKey',
        });
        expect(totpConfirmSchema.parse({ code: '1', name: '' })).toEqual({
            code: '1',
            name: '',
        });
        expect(
            securityKeyNameSchema.safeParse({ name: 'x'.repeat(65) }).success,
        ).toBe(false);
    });
});
