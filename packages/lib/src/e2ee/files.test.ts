import { decryptFile, encryptFile } from '@busypeople/lib/e2ee/files';

import { describe, it } from 'vitest';

describe('private chat files', () => {
    it('encrypts each file with its own key', ({ expect }) => {
        const bytes = new TextEncoder().encode('a picture, really');
        const a = encryptFile(bytes);
        const b = encryptFile(bytes);
        expect(a.key).not.toBe(b.key);
        expect(a.sealed).not.toEqual(bytes);
        expect(decryptFile(a.sealed, a.key)).toEqual(bytes);
        // Another key, or a changed byte: refused.
        expect(() => decryptFile(a.sealed, b.key)).toThrow();
        const tampered = a.sealed.slice();
        tampered[20] ^= 1;
        expect(() => decryptFile(tampered, a.key)).toThrow();
    });
});
