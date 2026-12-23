import React from 'react';

import {
    type BackupEntry,
    decodePasswordParams,
    encodePasswordParams,
    type IBackupRecord,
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
import { isCommonPassword } from '@busypeople/lib/e2ee/common-passwords/check';
import type { IEpoch } from '@busypeople/lib/e2ee/group';
import type { SecretsStore } from '@busypeople/lib/e2ee/secrets';
import { describeError } from '@busypeople/lib/error/describe';
import type { E2eeBackupOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import BackupContext, {
    type BackupSecret,
    type BackupStatus,
    type IBackupValue,
} from '@busypeople/ui/hooks/e2ee-backup/context';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useTransport from '@busypeople/ui/hooks/transport/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { openSecretsStore } from '@busypeople/ui/lib/e2ee-store';

/** Read keys are gathered and uploaded at most this often. */
const UPLOAD_EVERY_MS = 60_000;
const CHUNKS_PAGE = 100;
const RECORD = 'backup';

/** A chat's stored group (see the private chats engine): its epochs. */
interface IStoredGroup {
    epochs: Record<string, IEpoch>;
    state: null | Uint8Array;
}

function status404(err: unknown): boolean {
    return (
        (err as { response?: { status?: number } } | null)?.response?.status ===
        404
    );
}

/**
 * The user's key backup (§9 of the chats contract), from this browser: a
 * backup key, wrapped by a recovery key and by the master password
 * (argon2id), encrypts chunks of what the devices hold (the identity and
 * the read keys of each chat's epochs). The server only keeps opaque
 * bytes. This browser uploads what it learns, at most every minute, while
 * it holds the backup key.
 */
export default function BackupProvider({ children }: React.PropsWithChildren) {
    const { e2ee: api, serverURL } = useAPI();
    const { user } = useAuth();
    const { adopt, deviceId, getSecrets, status: e2ee } = useE2EE();
    const { chats } = useChats();
    const { appDomain, workspace } = useWorkspace();
    // The platform's own store of secrets, if it gives one.
    const { secrets } = useTransport();
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const logger = React.useMemo(
        () => getLogger('@busypeople/ui/hooks/e2ee-backup'),
        [getLogger],
    );
    const me = user?.id;
    const workspaceId = workspace?.id;
    const [status, setStatus] = React.useState<BackupStatus>('loading');
    const [round, setRound] = React.useState(0);
    const [withheld, setWithheld] = React.useState<string[]>([]);
    const queued = React.useRef(new Set<string>());

    const storeRef = React.useRef<Promise<SecretsStore> | null>(null);
    const store = React.useCallback(() => {
        storeRef.current ??= openSecretsStore(
            serverURL ?? location.origin,
            appDomain,
            secrets,
        );
        return storeRef.current;
    }, [appDomain, secrets, serverURL]);

    const record = React.useCallback(async () => {
        if (!me) return undefined;
        return (await store()).loadRecord<IBackupRecord>(me, RECORD);
    }, [me, store]);

    const saveRecord = React.useCallback(
        async (value: IBackupRecord) => {
            if (!me) return;
            await (await store()).saveRecord(me, RECORD, value);
        },
        [me, store],
    );

    // The backup's state on the server, read once per user and refresh: the
    // effect below runs again as its helpers settle (the store's settings).
    const reading = React.useRef<{
        key: string;
        request: Promise<E2eeBackupOutput>;
    } | null>(null);
    const readBackup = React.useCallback(
        (key: string) => {
            if (reading.current?.key !== key) {
                reading.current = {
                    key,
                    request: api.e2eeBackupGet().then((res) => res.data),
                };
            }
            return reading.current.request;
        },
        [api],
    );

    // Where the backup stands for this browser.
    React.useEffect(() => {
        if (!me) return;
        if (e2ee === 'loading') {
            setStatus('loading');
            return;
        }
        let cancelled = false;
        const key = `${me}:${round}`;
        if (e2ee !== 'ready') {
            setStatus('unavailable');
            // No keys here, an identity elsewhere: restorable?
            if (e2ee === 'link') {
                readBackup(key)
                    .then(() => {
                        if (!cancelled) setStatus('restorable');
                    })
                    .catch(() => undefined);
            }
            return () => {
                cancelled = true;
            };
        }
        (async () => {
            let backup: E2eeBackupOutput;
            try {
                backup = await readBackup(key);
            } catch (err) {
                if (!status404(err)) throw err;
                if (!cancelled) setStatus('none');
                return;
            }
            const kept = await record();
            if (cancelled) return;
            setStatus(kept?.version === backup.version ? 'ready' : 'locked');
        })().catch((err: unknown) => {
            logger.warn('could not read the backup', describeError(err));
            if (!cancelled) setStatus('error');
        });
        return () => {
            cancelled = true;
        };
    }, [e2ee, logger, me, readBackup, record, round]);

    const refresh = React.useCallback(() => setRound((r) => r + 1), []);

    // Set up or removed elsewhere (`e2ee.updated`): read again.
    const { subscribe } = useRealtime();
    React.useEffect(
        () =>
            subscribe((frame) => {
                if (frame.type === 'e2ee.updated') refresh();
            }),
        [refresh, subscribe],
    );
    useMissedChanges(refresh);

    // Uploads what this browser holds and the backup doesn't yet: the
    // identity, and the read keys of the chats queued (all of them with
    // `everything`).
    const upload = React.useCallback(
        async (everything = false) => {
            const kept = await record();
            const secrets = await getSecrets();
            if (!kept || !secrets?.device || !me) return;
            const entries: BackupEntry[] = [];
            const done = {
                ...kept.uploaded,
                chats: { ...kept.uploaded.chats },
            };
            if (kept.uploaded.identity !== secrets.identity.version) {
                entries.push({
                    secretKey: secrets.identity.secretKey,
                    t: 'identity',
                    version: secrets.identity.version,
                });
                done.identity = secrets.identity.version;
            }
            const chatIds = everything
                ? [...chats.values()]
                      .filter((c) => c.visibility === 'private')
                      .map((c) => c.id)
                : [...queued.current];
            queued.current.clear();
            const byWorkspace: BackupEntry[] = [];
            for (const chatId of chatIds) {
                const group = await (
                    await store()
                ).loadRecord<IStoredGroup>(me, `chat:${chatId}`);
                if (!group) continue;
                // Keys as `epochKey` gives them (older lists: numbers).
                const sent = new Set((done.chats[chatId] ?? []).map(String));
                const fresh = Object.entries(group.epochs).filter(
                    ([key]) => !sent.has(key),
                );
                if (!fresh.length) continue;
                byWorkspace.push({
                    chat: chatId,
                    epochs: Object.fromEntries(fresh),
                    t: 'epochs',
                });
                done.chats[chatId] = [...sent, ...fresh.map(([key]) => key)];
            }
            const post = (chunk: string, workspace?: string) =>
                api.e2eeBackupChunksPost({
                    chunk,
                    device: secrets.device!.id,
                    version: kept.version,
                    workspace,
                });
            for (const chunk of sealChunks(kept.key, entries)) {
                await post(chunk);
            }
            for (const chunk of sealChunks(kept.key, byWorkspace)) {
                await post(chunk, workspaceId);
            }
            if (entries.length || byWorkspace.length) {
                await saveRecord({ ...kept, uploaded: done });
                logger.debug('backed up', {
                    chats: byWorkspace.length,
                    identity: entries.length > 0,
                });
            }
        },
        [
            api,
            chats,
            getSecrets,
            logger,
            me,
            record,
            saveRecord,
            store,
            workspaceId,
        ],
    );

    // Every minute, what was queued; at start, every private chat (new
    // epochs while away, or another workspace's).
    React.useEffect(() => {
        if (status !== 'ready') return;
        const run = (everything: boolean) =>
            void upload(everything).catch((err: unknown) => {
                logger.debug('backup upload failed', describeError(err));
                // Replaced by another device: open it again.
                if (
                    (err as { response?: { status?: number } } | null)?.response
                        ?.status === 409
                ) {
                    refresh();
                }
            });
        run(true);
        const timer = setInterval(() => run(false), UPLOAD_EVERY_MS);
        return () => clearInterval(timer);
    }, [logger, refresh, status, upload]);

    const queue = React.useCallback((chatId: string) => {
        queued.current.add(chatId);
    }, []);

    // Checked here only: the server keeps the backup key wrapped with this
    // password, and could open the backup if it ever saw it.
    const checkPassword = React.useCallback(
        async (password: string) => {
            const policy = (await api.e2eeBackupPolicyGet()).data;
            if (
                !password ||
                passwordEntropyBits(password) < policy.min_entropy_bits
            ) {
                return __(
                    'Too weak for a master password: make it longer, or mix in capitals, digits and symbols.',
                );
            }
            if (await isCommonPassword(password)) {
                return __(
                    'Too common for a master password: choose one that is harder to guess.',
                );
            }
            return null;
        },
        [__, api],
    );

    // Opens the backup's key with the master password or the recovery key.
    const openKey = React.useCallback(
        async (backup: E2eeBackupOutput, secret: BackupSecret) => {
            if ('recovery' in secret) {
                const key = readRecoveryKey(secret.recovery);
                if (!key) throw new Error('not a recovery key');
                return unwrapBackupKey(backup.recovery_wrap, key);
            }
            const params = decodePasswordParams(backup.password_params);
            return unwrapBackupKey(
                backup.password_wrap,
                await passwordKey(secret.password, params),
            );
        },
        [],
    );

    const setUp = React.useCallback(
        async (password: string) => {
            const backupKey = newBackupKey();
            const recovery = newRecoveryKey();
            const params = newPasswordParams();
            const res = await api.e2eeBackupPut({
                password_method: 'argon2id',
                password_params: encodePasswordParams(params),
                password_wrap: wrapBackupKey(
                    backupKey,
                    await passwordKey(password, params),
                ),
                recovery_wrap: wrapBackupKey(backupKey, recovery.key),
            });
            await saveRecord({
                key: backupKey,
                uploaded: { chats: {} },
                version: res.data.version,
            });
            refresh();
            return recovery.text;
        },
        [api, refresh, saveRecord],
    );

    const unlock = React.useCallback(
        async (secret: BackupSecret) => {
            const backup = (await api.e2eeBackupGet()).data;
            const key = await openKey(backup, secret);
            await saveRecord({
                key,
                uploaded: { chats: {} },
                version: backup.version,
            });
            refresh();
        },
        [api, openKey, refresh, saveRecord],
    );

    const changePassword = React.useCallback(
        async (password: string) => {
            const kept = await record();
            if (!kept) throw new Error('no backup key here');
            const params = newPasswordParams();
            await api.e2eeBackupPatch({
                password_method: 'argon2id',
                password_params: encodePasswordParams(params),
                password_wrap: wrapBackupKey(
                    kept.key,
                    await passwordKey(password, params),
                ),
                version: kept.version,
            });
        },
        [api, record],
    );

    const remove = React.useCallback(async () => {
        await api.e2eeBackupDelete();
        if (me) await (await store()).removeRecord(me, RECORD);
        refresh();
    }, [api, me, refresh, store]);

    const restore = React.useCallback(
        async (secret: BackupSecret, deviceName: string) => {
            if (!me) throw new Error('signed out');
            const backup = (await api.e2eeBackupGet()).data;
            const key = await openKey(backup, secret);
            const entries: BackupEntry[] = [];
            let withheld: string[] = [];
            for (let after: string | undefined; ;) {
                const page = (await api.e2eeBackupChunksGet(after, CHUNKS_PAGE))
                    .data;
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
            const { chats: restored, identity } = mergeEntries(entries);
            if (!identity) throw new Error('the backup holds no identity');
            const device = await adopt(identity, deviceName);
            // The read keys: history readable, this device waits to be
            // added to each chat's group.
            for (const [chatId, epochs] of restored) {
                const group: IStoredGroup = { epochs, state: null };
                await (await store()).saveRecord(me, `chat:${chatId}`, group);
            }
            await saveRecord({
                key,
                uploaded: {
                    chats: Object.fromEntries(
                        [...restored].map(([chat, epochs]) => [
                            chat,
                            Object.keys(epochs),
                        ]),
                    ),
                    identity: identity.version,
                },
                version: backup.version,
            });
            await api.e2eeBackupRestoredPost({ device });
            setWithheld(withheld);
            refresh();
        },
        [adopt, api, me, openKey, refresh, saveRecord, store],
    );

    // A new device id (restored, linked): read the state again.
    React.useEffect(() => {
        refresh();
    }, [refresh, /* effect dep */ deviceId]);

    const value = React.useMemo<IBackupValue>(
        () => ({
            changePassword,
            checkPassword,
            queue,
            remove,
            restore,
            setUp,
            status,
            unlock,
            withheld,
        }),
        [
            changePassword,
            checkPassword,
            queue,
            remove,
            restore,
            setUp,
            status,
            unlock,
            withheld,
        ],
    );

    return (
        <BackupContext.Provider value={value}>
            {children}
        </BackupContext.Provider>
    );
}
