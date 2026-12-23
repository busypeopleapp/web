import { isCommonPassword } from '@busypeople/lib/e2ee/common-passwords/check';
import { COMMON_PASSWORDS } from '@busypeople/lib/e2ee/common-passwords/list';

import { describe, expect, it } from 'vitest';

describe('isCommonPassword', () => {
    it('knows the common passwords, whatever their case', async () => {
        await expect(isCommonPassword('password1')).resolves.toBe(true);
        await expect(isCommonPassword('PassWord1')).resolves.toBe(true);
    });

    it('takes the others, one that only holds a common one too', async () => {
        await expect(isCommonPassword('password1 and more')).resolves.toBe(
            false,
        );
        await expect(isCommonPassword('Correct-Horse-42!')).resolves.toBe(
            false,
        );
    });

    it('has the whole list, in lower case', () => {
        const list = COMMON_PASSWORDS.trim().split('\n');
        expect(list).toHaveLength(3309);
        expect(list.every((p) => p.length >= 8 && p === p.toLowerCase())).toBe(
            true,
        );
    });
});
