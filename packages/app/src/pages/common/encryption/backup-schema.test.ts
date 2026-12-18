import {
    backupSecretSchema,
    masterPasswordSchema,
    savedSchema,
    toBackupSecret,
} from '@busypeople/app/pages/common/encryption/backup-schema';

import { describe, it } from 'vitest';

describe('backup forms', () => {
    it('needs the master password twice the same', ({ expect }) => {
        const schema = masterPasswordSchema({ mismatch: 'differ' });
        expect(
            schema.safeParse({ confirmation: 'a', password: 'b' }).error
                ?.issues[0],
        ).toMatchObject({ message: 'differ', path: ['confirmation'] });
        expect(
            schema.safeParse({ confirmation: 'a', password: 'a' }).success,
        ).toBe(true);
    });

    it('needs the recovery key saved', ({ expect }) => {
        const schema = savedSchema({ unchecked: 'save it' });
        expect(
            schema.safeParse({ saved: false }).error?.issues[0].message,
        ).toBe('save it');
        expect(schema.safeParse({ saved: true }).success).toBe(true);
    });

    it('takes the password or the recovery key', ({ expect }) => {
        const parsed = backupSecretSchema.parse({
            kind: 'recovery',
            value: ' ABCD ',
        });
        expect(toBackupSecret(parsed)).toEqual({ recovery: 'ABCD' });
        expect(toBackupSecret({ kind: 'password', value: 'secret' })).toEqual({
            password: 'secret',
        });
    });
});
