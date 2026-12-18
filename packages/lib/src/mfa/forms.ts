import {
    zMfaPostTotpConfirmInput,
    zMfaPostWebAuthnInput,
    zSessionsPostMfaInput,
    zSessionsPostReauthInput,
} from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

// A code as typed: spaces left out (apps show "123 456").
const code = (max: number) =>
    z
        .string()
        .transform((v) => v.replace(/\s+/g, ''))
        .pipe(z.string().min(1).max(max));

/**
 * A code answering a sign-in's second factor: an authenticator app's, or a
 * recovery code. Whether to trust the browser goes with it.
 */
export const mfaCodeSchema = z.object({
    code: code(zSessionsPostMfaInput.shape.code.unwrap().maxLength ?? 32),
    trust_browser: z.boolean(),
});
export type MfaCodeValues = z.input<typeof mfaCodeSchema>;

/** Confirming it is the user with their password. */
export const reauthPasswordSchema = z.object({
    password: zSessionsPostReauthInput.shape.password.unwrap().min(1),
});
export type ReauthPasswordValues = z.input<typeof reauthPasswordSchema>;

/** Confirming it is the user with a code of their authenticator app. */
export const reauthCodeSchema = z.object({
    code: code(zSessionsPostReauthInput.shape.code.unwrap().maxLength ?? 32),
});
export type ReauthCodeValues = z.input<typeof reauthCodeSchema>;

/** Adding an authenticator app: a code it shows, and its name. */
export const totpConfirmSchema = z.object({
    code: code(zMfaPostTotpConfirmInput.shape.code.maxLength ?? 16),
    name: zMfaPostTotpConfirmInput.shape.name.unwrap().trim(),
});
export type TotpConfirmValues = z.input<typeof totpConfirmSchema>;

/** Adding a security key: its name (the server's default when empty). */
export const securityKeyNameSchema = z.object({
    name: zMfaPostWebAuthnInput.shape.name.unwrap().trim(),
});
export type SecurityKeyNameValues = z.input<typeof securityKeyNameSchema>;
