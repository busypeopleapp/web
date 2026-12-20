import type { BackupEntry } from '@busypeople/lib/e2ee/backup';
import { toBase64 } from '@busypeople/lib/e2ee/bytes';

/**
 * Backup entries as the JSON a chunk seals (see `sealChunks` in
 * `backup.ts`): bytes as `{"$b": "<standard base64>"}`, everything else as
 * it is. What a backup vector's `entries` holds.
 */
export function toWireEntries(entries: BackupEntry[]): unknown {
    return JSON.parse(
        JSON.stringify(entries, (_, v: unknown) =>
            v instanceof Uint8Array ? { $b: toBase64(v) } : v,
        ),
    );
}
