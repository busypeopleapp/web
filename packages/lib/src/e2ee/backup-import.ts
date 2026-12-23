import {
    type BackupEntry,
    type IBackupRecord,
    mergeEntries,
    openChunk,
} from '@busypeople/lib/e2ee/backup';
import { equalBytes } from '@busypeople/lib/e2ee/bytes';
import type { IEpoch } from '@busypeople/lib/e2ee/group';
import type { SecretsStore } from '@busypeople/lib/e2ee/secrets';
import type { E2eeApi } from '@busypeople/server/client/api';

/** The name of the device's record of the backup (`IBackupRecord`). */
export const BACKUP_RECORD = 'backup';
const CHUNKS_PAGE = 100;

/** A chat's stored group (see the private chats engine): its epochs. */
export interface IStoredGroup {
    epochs: Record<string, IEpoch>;
    state: null | Uint8Array;
}

/**
 * What the backup holds, opened with its key: the identity, the read keys
 * of each chat, and the workspaces the server keeps out of it.
 */
export async function readBackupChunks(
    api: Pick<E2eeApi, 'e2eeBackupChunksGet'>,
    key: Uint8Array,
) {
    const entries: BackupEntry[] = [];
    let withheld: string[] = [];
    for (let after: string | undefined; ;) {
        const page = (await api.e2eeBackupChunksGet(after, CHUNKS_PAGE)).data;
        withheld = page.withheld ?? withheld;
        for (const chunk of page.list) {
            try {
                entries.push(...openChunk(key, chunk.chunk));
            } catch {
                // A chunk of an older backup key: skipped.
            }
        }
        if (page.list.length < CHUNKS_PAGE) break;
        after = page.list.at(-1)!.id;
    }
    return { ...mergeEntries(entries), withheld };
}

/**
 * Adds to the device the read keys of a backup it holds the key of but
 * never read (linked from another device, which sent the key): the history
 * becomes readable, without a password. The groups already on the device
 * keep their state and their own keys. Call it before the private chats
 * start: they hold their groups in memory.
 *
 * @returns How many chats had keys in the backup; `null` if there was
 * nothing to read (no backup key here, or already read).
 */
export async function importBackup(
    api: Pick<E2eeApi, 'e2eeBackupChunksGet'>,
    store: SecretsStore,
    userId: string,
): Promise<null | number> {
    const record = () => store.loadRecord<IBackupRecord>(userId, BACKUP_RECORD);
    const kept = await record();
    if (!kept || kept.read) return null;
    const { chats, identity } = await readBackupChunks(api, kept.key);
    const uploaded = {
        chats: { ...kept.uploaded.chats },
        identity: identity?.version ?? kept.uploaded.identity,
    };
    for (const [chatId, epochs] of chats) {
        const name = `chat:${chatId}`;
        const group = await store.loadRecord<IStoredGroup>(userId, name);
        await store.saveRecord(userId, name, {
            state: null,
            ...group,
            epochs: { ...epochs, ...group?.epochs },
        } satisfies IStoredGroup);
        uploaded.chats[chatId] = [
            ...new Set([
                ...(uploaded.chats[chatId] ?? []).map(String),
                ...Object.keys(epochs),
            ]),
        ];
    }
    // Replaced meanwhile (restored, set up again): that one stays.
    const now = await record();
    if (now && equalBytes(now.key, kept.key)) {
        await store.saveRecord(userId, BACKUP_RECORD, {
            ...now,
            read: true,
            uploaded,
        } satisfies IBackupRecord);
    }
    return chats.size;
}
