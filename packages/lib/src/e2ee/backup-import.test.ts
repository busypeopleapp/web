import {
    type BackupEntry,
    type IBackupRecord,
    newBackupKey,
    sealChunks,
} from '@busypeople/lib/e2ee/backup';
import {
    BACKUP_RECORD,
    importBackup,
    type IStoredGroup,
    readBackupChunks,
} from '@busypeople/lib/e2ee/backup-import';
import type { IEpoch } from '@busypeople/lib/e2ee/group';
import { SecretsStore } from '@busypeople/lib/e2ee/secrets';
import type { E2eeApi } from '@busypeople/server/client/api';

import { describe, it, vi } from 'vitest';

const ME = 'u1';

const epoch = (byte: number): IEpoch => ({
    key: Uint8Array.of(byte),
    members: [],
});

const epochs = (chat: string, keys: Record<string, IEpoch>): BackupEntry => ({
    chat,
    epochs: keys,
    t: 'epochs',
});

function memoryStore() {
    const records = new Map<string, Uint8Array>();
    return new SecretsStore(
        {
            get: (k) => Promise.resolve(records.get(k)),
            put: (k, v) => Promise.resolve(void records.set(k, v)),
            remove: (k) => Promise.resolve(void records.delete(k)),
        },
        'server',
    );
}

/** A server's chunks, given by page as it does. */
function server(chunks: string[], withheld?: string[]) {
    const e2eeBackupChunksGet = vi.fn((after?: string, limit = 100) => {
        const from = after === undefined ? 0 : Number(after) + 1;
        const list = chunks
            .map((chunk, i) => ({ chunk, created_at: '', id: String(i) }))
            .slice(from, from + limit);
        return Promise.resolve({ data: { list, withheld } });
    });
    return { e2eeBackupChunksGet } as unknown as Pick<
        E2eeApi,
        'e2eeBackupChunksGet'
    > & { e2eeBackupChunksGet: typeof e2eeBackupChunksGet };
}

/** The record a link leaves: the key, nothing read. */
const linked = (key: Uint8Array): IBackupRecord => ({
    key,
    uploaded: { chats: {} },
    version: 1,
});

describe('reading a backup into a device', () => {
    it('reads every page, skipping the chunks of another key', async ({
        expect,
    }) => {
        const key = newBackupKey();
        const chunks = Array.from(
            { length: 150 },
            (_, i) => sealChunks(key, [epochs('c1', { [i]: epoch(i) })])[0],
        );
        chunks[3] = sealChunks(newBackupKey(), [
            epochs('c2', { 0: epoch(1) }),
        ])[0];
        const api = server(chunks, ['w1']);
        const read = await readBackupChunks(api, key);
        expect(api.e2eeBackupChunksGet).toHaveBeenCalledTimes(2);
        expect([...read.chats.keys()]).toEqual(['c1']);
        expect(Object.keys(read.chats.get('c1')!)).toHaveLength(149);
        expect(read.withheld).toEqual(['w1']);
    });

    it('adds the read keys once, and keeps the groups there', async ({
        expect,
    }) => {
        const key = newBackupKey();
        const store = memoryStore();
        await store.saveRecord(ME, BACKUP_RECORD, linked(key));
        await store.saveRecord(ME, 'chat:c1', {
            devices: 'digest',
            epochs: { '1:2': epoch(12), 4: epoch(4) },
            generation: 1,
            state: Uint8Array.of(9),
        });
        const api = server(
            sealChunks(key, [
                { secretKey: Uint8Array.of(7), t: 'identity', version: 3 },
                epochs('c1', { 3: epoch(3), 4: epoch(40) }),
                epochs('c2', { 0: epoch(1) }),
            ]),
        );

        expect(await importBackup(api, store, ME)).toBe(2);
        expect(await store.loadRecord(ME, 'chat:c1')).toEqual({
            devices: 'digest',
            epochs: { '1:2': epoch(12), 3: epoch(3), 4: epoch(4) },
            generation: 1,
            state: Uint8Array.of(9),
        });
        expect(await store.loadRecord<IStoredGroup>(ME, 'chat:c2')).toEqual({
            epochs: { 0: epoch(1) },
            state: null,
        });
        // Only what the backup holds counts as uploaded.
        expect(await store.loadRecord(ME, BACKUP_RECORD)).toEqual({
            key,
            read: true,
            uploaded: { chats: { c1: ['3', '4'], c2: ['0'] }, identity: 3 },
            version: 1,
        });

        expect(await importBackup(api, store, ME)).toBeNull();
        expect(api.e2eeBackupChunksGet).toHaveBeenCalledTimes(1);
    });

    it('asks for nothing without a backup key', async ({ expect }) => {
        const api = server([]);
        expect(await importBackup(api, memoryStore(), ME)).toBeNull();
        expect(api.e2eeBackupChunksGet).not.toHaveBeenCalled();
    });

    it('stays to do when the server fails', async ({ expect }) => {
        const key = newBackupKey();
        const store = memoryStore();
        await store.saveRecord(ME, BACKUP_RECORD, linked(key));
        const api = server(sealChunks(key, [epochs('c1', { 0: epoch(1) })]));
        api.e2eeBackupChunksGet.mockRejectedValueOnce(new Error('503'));
        await expect(importBackup(api, store, ME)).rejects.toThrow('503');
        expect(await importBackup(api, store, ME)).toBe(1);
    });

    it('leaves the record of a backup replaced meanwhile', async ({
        expect,
    }) => {
        const key = newBackupKey();
        const replaced = { ...linked(newBackupKey()), version: 2 };
        const store = memoryStore();
        await store.saveRecord(ME, BACKUP_RECORD, linked(key));
        const api = server([]);
        api.e2eeBackupChunksGet.mockImplementationOnce(async () => {
            await store.saveRecord(ME, BACKUP_RECORD, replaced);
            return { data: { list: [], withheld: undefined } };
        });
        await importBackup(api, store, ME);
        expect(await store.loadRecord(ME, BACKUP_RECORD)).toEqual(replaced);
    });
});
