import {
    zUsersPatchMePasswordInput,
    zUsersRecoverPatchInput,
} from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** The public setting giving a password's minimum length. */
export const PASSWORD_MIN_LENGTH_SETTING = 'auth.password.min_length';

/**
 * A password's minimum length, from its public setting: at least 1
 * (required) while the setting is unknown or not a number. The server
 * checks its other rules (entropy, common passwords).
 *
 * @param setting - The setting's value.
 */
export function passwordMinLength(setting: string | undefined): number {
    const value = Number.parseInt(setting ?? '', 10);
    return Number.isFinite(value) && value > 1 ? value : 1;
}

/**
 * The password change form: the current password, the new one typed
 * twice, and whether to sign the other sessions out. A first password (an
 * account without one) has no current password to give.
 *
 * @param minLength - The new password's minimum length.
 * @param mismatch - The message for a confirmation that differs.
 * @param hasPassword - The account has a password already.
 */
export function changePasswordSchema(
    minLength: number,
    mismatch: string,
    hasPassword = true,
) {
    const current = zUsersPatchMePasswordInput.shape.current_password;
    return zUsersPatchMePasswordInput
        .extend({
            current_password: hasPassword ? current.min(1) : current,
            password: zUsersPatchMePasswordInput.shape.password.min(minLength),
            password_confirmation: z.string().min(1),
            sign_out_other_sessions: z.boolean(),
        })
        .refine((v) => v.password === v.password_confirmation, {
            message: mismatch,
            path: ['password_confirmation'],
        });
}
export type ChangePasswordValues = z.infer<
    ReturnType<typeof changePasswordSchema>
>;

/** An empty password change form, the other sessions signed out. */
export const defaultChangePassword: ChangePasswordValues = {
    current_password: '',
    password: '',
    password_confirmation: '',
    sign_out_other_sessions: true,
};

/**
 * The password recovery form: the new password typed twice, and whether
 * to sign every session out.
 *
 * @param minLength - The new password's minimum length.
 * @param mismatch - The message for a confirmation that differs.
 */
export function recoverPasswordSchema(minLength: number, mismatch: string) {
    return z
        .object({
            password: zUsersRecoverPatchInput.shape.password.min(minLength),
            password_confirmation: z.string().min(1),
            sign_out_other_sessions: z.boolean(),
        })
        .refine((v) => v.password === v.password_confirmation, {
            message: mismatch,
            path: ['password_confirmation'],
        });
}
export type RecoverPasswordValues = z.infer<
    ReturnType<typeof recoverPasswordSchema>
>;
