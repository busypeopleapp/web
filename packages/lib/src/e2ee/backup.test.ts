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
    setArgon2id,
    unwrapBackupKey,
    wrapBackupKey,
} from '@busypeople/lib/e2ee/backup';
import { fromBase64, toBase64 } from '@busypeople/lib/e2ee/bytes';

import { afterEach, describe, it, vi } from 'vitest';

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

describe("the master password's argon2id", () => {
    // Light settings and a fixed salt: a key checked against Node's own
    // argon2id (crypto.argon2Sync), version 0x13.
    const params = {
        m: 1024,
        p: 1,
        salt: toBase64(Uint8Array.from({ length: 16 }, (_, i) => i)),
        t: 2,
    };
    const KEY =
        '77237b8a217dfd77699617e3893817f9fa215bff881849f3c007154da0b4788d';
    const hex = (bytes: Uint8Array) =>
        [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

    afterEach(() => setArgon2id());

    it('derives the same key as before by default (hash-wasm)', async ({
        expect,
    }) => {
        expect(hex(await passwordKey('correct horse', params))).toBe(KEY);
    });

    it('uses the argon2id given instead, with the settings', async ({
        expect,
    }) => {
        const native = vi.fn(() => Promise.resolve(new Uint8Array(32).fill(7)));
        setArgon2id(native);
        const key = await passwordKey('correct horse', params);
        expect(native).toHaveBeenCalledExactlyOnceWith({
            length: 32,
            m: 1024,
            p: 1,
            password: 'correct horse',
            salt: fromBase64(params.salt),
            t: 2,
        });
        expect(key).toEqual(new Uint8Array(32).fill(7));
        expect(key).toBeInstanceOf(Uint8Array);
    });

    it('goes back to hash-wasm once unset', async ({ expect }) => {
        setArgon2id(() => Promise.resolve(new Uint8Array(32)));
        setArgon2id();
        expect(hex(await passwordKey('correct horse', params))).toBe(KEY);
    });
});
