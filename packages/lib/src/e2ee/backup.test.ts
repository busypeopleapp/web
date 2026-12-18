import {
    type BackupEntry,
    decodePasswordParams,
    encodePasswordParams,
    mergeEntries,
    newBackupKey,
    newPasswordParams,
    newRecoveryKey,
    openChunk,
    passwordEntropyBits,
    passwordKey,
    readRecoveryKey,
    sealChunks,
    unwrapBackupKey,
    wrapBackupKey,
} from '@busypeople/lib/e2ee/backup';

import { describe, it } from 'vitest';

describe('key backups', () => {
    it('reads a recovery key back, however typed', ({ expect }) => {
        const { key, text } = newRecoveryKey();
        expect(text).toMatch(
            /^([0-9A-HJKMNP-TV-Z]{4}-){12}[0-9A-HJKMNP-TV-Z]{4}$/,
        );
        expect(readRecoveryKey(text)).toEqual(key);
        expect(readRecoveryKey(text.toLowerCase().replace(/-/g, ' '))).toEqual(
            key,
        );
        expect(readRecoveryKey('not a key')).toBeNull();
        expect(readRecoveryKey(text.slice(0, -1))).toBeNull();
    });

    it('wraps the backup key with the recovery key or the password', async ({
        expect,
    }) => {
        const backupKey = newBackupKey();
        const recovery = newRecoveryKey();
        const wrapped = wrapBackupKey(backupKey, recovery.key);
        expect(unwrapBackupKey(wrapped, recovery.key)).toEqual(backupKey);
        expect(() => unwrapBackupKey(wrapped, newRecoveryKey().key)).toThrow();

        // Light settings: the test only checks it's deterministic.
        const params = { ...newPasswordParams(), m: 1024, t: 1 };
        const a = await passwordKey('correct horse', params);
        expect(await passwordKey('correct horse', params)).toEqual(a);
        expect(await passwordKey('correct hors', params)).not.toEqual(a);
        expect(unwrapBackupKey(wrapBackupKey(backupKey, a), a)).toEqual(
            backupKey,
        );
    });

    it('counts password strength like the server', ({ expect }) => {
        expect(passwordEntropyBits('')).toBe(0);
        // 8 × log2(26) = 37.6
        expect(passwordEntropyBits('abcdefgh')).toBe(37);
        // 12 × log2(26 + 26 + 10 + 32) = 78.6
        expect(passwordEntropyBits('Abcdefgh12!?')).toBe(78);
        // Bytes, not characters: "é" is two.
        expect(passwordEntropyBits('é')).toBe(Math.floor(2 * Math.log2(26)));
    });

    it('splits entries into chunks small enough, and reads them back', ({
        expect,
    }) => {
        const backupKey = newBackupKey();
        const epochs: BackupEntry = {
            chat: 'c1',
            epochs: Object.fromEntries(
                Array.from({ length: 600 }, (_, i) => [
                    i,
                    {
                        key: crypto.getRandomValues(new Uint8Array(32)),
                        members: [
                            {
                                deviceKey: crypto.getRandomValues(
                                    new Uint8Array(32),
                                ),
                                userId: 'u1',
                            },
                        ],
                    },
                ]),
            ),
            t: 'epochs',
        };
        const identity: BackupEntry = {
            secretKey: new Uint8Array([1, 2, 3]),
            t: 'identity',
            version: 2,
        };
        const chunks = sealChunks(backupKey, [identity, epochs]);
        expect(chunks.length).toBeGreaterThan(1);
        for (const chunk of chunks) {
            expect(chunk.length).toBeLessThanOrEqual(87_384);
        }
        const read = chunks.flatMap((c) => openChunk(backupKey, c));
        expect(read[0]).toEqual(identity);
        const merged = Object.assign(
            {},
            ...read
                .filter((e) => e.t === 'epochs')
                .map((e) => (e as { epochs: object }).epochs),
        );
        expect(Object.keys(merged)).toHaveLength(600);
        expect(() => openChunk(newBackupKey(), chunks[0])).toThrow();
    });

    it('merges what chunks hold', ({ expect }) => {
        const key = crypto.getRandomValues(new Uint8Array(32));
        const epoch = { key, members: [] };
        const merged = mergeEntries([
            { secretKey: new Uint8Array([1]), t: 'identity', version: 1 },
            { chat: 'c', epochs: { 1: epoch }, t: 'epochs' },
            { secretKey: new Uint8Array([2]), t: 'identity', version: 2 },
            { chat: 'c', epochs: { 2: epoch }, t: 'epochs' },
        ]);
        expect(merged.identity).toEqual({
            secretKey: new Uint8Array([2]),
            version: 2,
        });
        expect(Object.keys(merged.chats.get('c')!)).toEqual(['1', '2']);
    });

    it('keeps the password settings as base64 bytes', ({ expect }) => {
        const params = newPasswordParams();
        const encoded = encodePasswordParams(params);
        // Base64, as the server's `format: byte` takes it.
        expect(encoded).toMatch(/^[A-Za-z0-9+/]+=*$/);
        expect(decodePasswordParams(encoded)).toEqual(params);
    });
});
