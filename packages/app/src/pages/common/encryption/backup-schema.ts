import * as z from 'zod';

/** A new master password, typed twice. */
export function masterPasswordSchema(messages: { mismatch: string }) {
    return z
        .object({
            confirmation: z.string().min(1),
            password: z.string().min(1),
        })
        .refine((v) => v.password === v.confirmation, {
            message: messages.mismatch,
            path: ['confirmation'],
        });
}
export type MasterPasswordValues = z.infer<
    ReturnType<typeof masterPasswordSchema>
>;
export const masterPasswordDefaults: MasterPasswordValues = {
    confirmation: '',
    password: '',
};

/** The recovery key was kept: the step can't be passed otherwise. */
export function savedSchema(messages: { unchecked: string }) {
    return z.object({
        saved: z.boolean().refine((v) => v, { message: messages.unchecked }),
    });
}
export type SavedValues = z.infer<ReturnType<typeof savedSchema>>;

/** What opens a backup: the master password, or the recovery key. */
export const backupSecretSchema = z.object({
    kind: z.enum(['password', 'recovery']),
    value: z.string().trim().min(1),
});
export type BackupSecretValues = z.infer<typeof backupSecretSchema>;
export const backupSecretDefaults: BackupSecretValues = {
    kind: 'password',
    value: '',
};

/** The secret as the backup takes it. */
export function toBackupSecret(
    values: BackupSecretValues,
): { password: string } | { recovery: string } {
    return values.kind === 'password'
        ? { password: values.value }
        : { recovery: values.value };
}
