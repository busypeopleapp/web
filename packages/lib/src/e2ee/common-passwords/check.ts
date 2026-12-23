/**
 * Whether a password is one of the most common ones, whatever its case.
 * Checked here, with a list loaded the first time: a master password must
 * never be sent to the server, which keeps the backup it opens.
 */
export async function isCommonPassword(password: string): Promise<boolean> {
    const { COMMON_PASSWORDS } =
        await import('@busypeople/lib/e2ee/common-passwords/list');
    return COMMON_PASSWORDS.split('\n').includes(password.toLowerCase());
}
