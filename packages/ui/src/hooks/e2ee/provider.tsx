import React from 'react';

import type { IBackupRecord } from '@busypeople/lib/e2ee/backup';
import {
    BACKUP_RECORD,
    importBackup,
} from '@busypeople/lib/e2ee/backup-import';
import { equalBytes, fromBase64, toBase64 } from '@busypeople/lib/e2ee/bytes';
import {
    KEY_PACKAGES_LOW,
    KEY_PACKAGES_TARGET,
    newKeyPackages,
} from '@busypeople/lib/e2ee/device';
import {
    deviceCredential,
    type ISigningKeyPair,
    isDeviceTrusted,
    newSigningKeyPair,
    sign,
    signingKeyPairOf,
} from '@busypeople/lib/e2ee/identity';
import {
    linkCode,
    linkFingerprint,
    newLinkKeyPair,
    openFromLink,
    readLinkCode,
    sealToLink,
} from '@busypeople/lib/e2ee/link';
import type {
    IDeviceSecrets,
    SecretsStore,
} from '@busypeople/lib/e2ee/secrets';
import { describeError } from '@busypeople/lib/error/describe';
import type { E2eeIdentityOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import E2EEContext, {
    type E2EEStatus,
    type IE2EEDevice,
    type IE2EEValue,
    type ILinkSession,
} from '@busypeople/ui/hooks/e2ee/context';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useBurst from '@busypeople/ui/hooks/realtime/use-burst';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useTransport from '@busypeople/ui/hooks/transport/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { openSecretsStore } from '@busypeople/ui/lib/e2ee-store';

/** A new device asks whether it was answered this often. */
const LINK_POLL_MS = 2_000;
/** Key packages kept locally at most (the server keeps 200 per device). */
const LOCAL_KEY_PACKAGES = 300;
/** Key packages are counted again this often, while the page stays open. */
const TOP_UP_MS = 60 * 60 * 1_000;

/** The signing key as it travels from one device to another. */
interface ILinkPayload {
    /** The backup key, when the sending device has one. */
    backup?: { key: string; version: number };
    secret_key: string;
    v: 1;
    version: number;
}

function status404(err: unknown): boolean {
    return (
        (err as { response?: { status?: number } } | null)?.response?.status ===
        404
    );
}

/**
 * End-to-end encryption on this browser (§9.1 of the chats contract):
 * reads the user's identity from the server and this browser's secrets,
 * tells where it stands, keeps its key packages topped up, and sets up,
 * links, revokes or replaces devices. Secrets never leave the browser,
 * except the signing key, encrypted to a new device of the same user.
 */
export default function E2EEProvider({ children }: React.PropsWithChildren) {
    const { e2ee: api, serverURL } = useAPI();
    const { user } = useAuth();
    const { appDomain } = useWorkspace();
    // The platform's own store of secrets, if it gives one.
    const { secrets } = useTransport();
    const { getLogger } = useLogger();
    const { onConnected, subscribe } = useRealtime();
    const logger = React.useMemo(
        () => getLogger('@busypeople/ui/hooks/e2ee'),
        [getLogger],
    );
    const me = user?.id;

    const [status, setStatus] = React.useState<E2EEStatus>('loading');
    const [identity, setIdentity] = React.useState<E2eeIdentityOutput | null>(
        null,
    );
    const [deviceId, setDeviceId] = React.useState<string | undefined>();
    const [version, setVersion] = React.useState(0);
    const storeRef = React.useRef<Promise<SecretsStore> | null>(null);

    const store = React.useCallback(() => {
        storeRef.current ??= openSecretsStore(
            serverURL ?? location.origin,
            appDomain,
            secrets,
        );
        return storeRef.current;
    }, [appDomain, secrets, serverURL]);

    // Uploads key packages until the device has the target count.
    const topUp = React.useCallback(
        async (secrets: IDeviceSecrets, left: number) => {
            if (!secrets.device || left >= KEY_PACKAGES_LOW) return secrets;
            const fresh = await newKeyPackages(
                secrets.userId,
                secrets.device,
                KEY_PACKAGES_TARGET - left,
            );
            await api.e2eeDevicesIdKeyPackagesPost(secrets.device.id, {
                key_packages: fresh.map((p) => p.encoded),
            });
            const next = {
                ...secrets,
                // The last resort stays; the oldest one-time ones go first.
                keyPackages: [
                    ...secrets.keyPackages.filter((p) => p.lastResort),
                    ...[
                        ...secrets.keyPackages.filter((p) => !p.lastResort),
                        ...fresh,
                    ].slice(-(LOCAL_KEY_PACKAGES - 1)),
                ],
            };
            await (await store()).save(next);
            logger.debug('key packages topped up', { added: fresh.length });
            return next;
        },
        [api, logger, store],
    );

    // Registers this browser as a device of the identity: its MLS key, its
    // credential signed by the identity, and its key packages.
    const register = React.useCallback(
        async (
            userId: string,
            id: ISigningKeyPair & { version: number },
            name: string,
        ) => {
            const keys = newSigningKeyPair();
            const credential = deviceCredential(userId, keys.publicKey);
            const res = await api.e2eeDevicesPost({
                credential: toBase64(credential),
                name,
                signature: toBase64(sign(credential, id.secretKey)),
            });
            const device = { id: res.data.id, name, ...keys };
            const packages = await newKeyPackages(
                userId,
                keys,
                KEY_PACKAGES_TARGET + 1,
            );
            await api.e2eeDevicesIdKeyPackagesPost(device.id, {
                key_packages: packages
                    .slice(0, KEY_PACKAGES_TARGET)
                    .map((p) => p.encoded),
                last_resort: packages[KEY_PACKAGES_TARGET].encoded,
            });
            await (
                await store()
            ).save({
                device,
                identity: {
                    publicKey: id.publicKey,
                    secretKey: id.secretKey,
                    version: id.version,
                },
                keyPackages: packages.map((p, i) =>
                    i === KEY_PACKAGES_TARGET ? { ...p, lastResort: true } : p,
                ),
                userId,
            });
            logger.info('device registered', { device: device.id });
            return device.id;
        },
        [api, logger, store],
    );

    // The backup's read keys, once per device and page: a browser linked
    // from another device has the backup's key, not what is in it yet.
    // Failed, it's for the next time the page loads: by then the private
    // chats hold their groups in memory.
    const imported = React.useRef<{
        device: string;
        done: Promise<void>;
    } | null>(null);
    const readBackup = React.useCallback(
        (userId: string, device: string) => {
            if (imported.current?.device === device) {
                return imported.current.done;
            }
            const done = (async () => {
                try {
                    const chats = await importBackup(
                        api,
                        await store(),
                        userId,
                    );
                    if (chats !== null) logger.info('backup read', { chats });
                } catch (err) {
                    logger.warn(
                        'could not read the backup',
                        describeError(err),
                    );
                }
            })();
            imported.current = { device, done };
            return done;
        },
        [api, logger, store],
    );

    // Where this browser stands.
    const load = React.useCallback(async () => {
        if (!me) return;
        // IndexedDB keeps the secrets, unless the platform gives its own
        // store.
        if (!globalThis.crypto?.subtle || (!secrets && !globalThis.indexedDB)) {
            setStatus('unsupported');
            return;
        }
        try {
            const secrets = await (await store()).load(me);
            let server: E2eeIdentityOutput;
            try {
                server = (await api.e2eeIdentityGet()).data;
            } catch (err) {
                if (!status404(err)) throw err;
                // No identity on the server: nothing kept here is valid.
                if (secrets) await (await store()).remove(me);
                setIdentity(null);
                setDeviceId(undefined);
                setStatus('none');
                return;
            }
            setIdentity(server);
            const signingKey = fromBase64(server.signing_key);
            if (
                !secrets ||
                !equalBytes(secrets.identity.publicKey, signingKey)
            ) {
                setDeviceId(undefined);
                setStatus('link');
                return;
            }
            const active = secrets.device
                ? server.devices.some((d) => d.id === secrets.device!.id)
                : false;
            // Before the private chats start, which `ready` does.
            if (active) await readBackup(me, secrets.device!.id);
            setDeviceId(active ? secrets.device!.id : undefined);
            if (!active) {
                setStatus('revoked');
                return;
            }
            setStatus('ready');
            const count = await api.e2eeDevicesIdKeyPackagesGet(
                secrets.device!.id,
            );
            await topUp(secrets, count.data.count);
        } catch (err) {
            logger.warn(
                'could not read the encryption state',
                describeError(err),
            );
            setStatus('error');
        }
    }, [api, logger, me, readBackup, secrets, store, topUp]);

    React.useEffect(() => {
        setStatus('loading');
        void load();
    }, [load, /* effect dep */ version]);

    const refresh = React.useCallback(() => setVersion((v) => v + 1), []);

    // The identity read again: only its devices when it's still this
    // browser's (no loading state); everything otherwise (a new identity
    // elsewhere, this device revoked, set up here or elsewhere).
    const reloadDevices = React.useCallback(async () => {
        if (!me) return;
        if (status !== 'ready') {
            refresh();
            return;
        }
        try {
            const server = (await api.e2eeIdentityGet()).data;
            const secrets = await (await store()).load(me);
            const kept =
                !!secrets?.device &&
                equalBytes(
                    secrets.identity.publicKey,
                    fromBase64(server.signing_key),
                ) &&
                server.devices.some((d) => d.id === secrets.device!.id);
            if (kept) setIdentity(server);
            else refresh();
        } catch (err) {
            logger.debug('could not read the devices', describeError(err));
        }
    }, [api, logger, me, refresh, status, store]);

    // Changed in another tab or on another device (`e2ee.updated`): a
    // device linked or revoked, a new identity, a backup…
    const devicesChanged = useBurst(() => void reloadDevices());
    React.useEffect(
        () =>
            subscribe((frame) => {
                if (frame.type === 'e2ee.updated') devicesChanged();
            }),
        [devicesChanged, subscribe],
    );
    useMissedChanges(devicesChanged);

    // A tab left open for days may hand out many key packages: count them
    // again every hour and after a reconnection (no live change tells they
    // were taken), and top them up.
    const recount = React.useCallback(async () => {
        if (!me) return;
        try {
            const secrets = await (await store()).load(me);
            if (!secrets?.device) return;
            const count = await api.e2eeDevicesIdKeyPackagesGet(
                secrets.device.id,
            );
            await topUp(secrets, count.data.count);
        } catch (err) {
            logger.debug('could not top up key packages', describeError(err));
        }
    }, [api, logger, me, store, topUp]);

    React.useEffect(() => {
        if (status !== 'ready') return;
        const timer = setInterval(() => void recount(), TOP_UP_MS);
        const stop = onConnected(({ reconnected }) => {
            if (reconnected) void recount();
        });
        return () => {
            clearInterval(timer);
            stop();
        };
    }, [onConnected, recount, status]);

    const setUp = React.useCallback(
        async (name: string) => {
            if (!me) return;
            const pair = newSigningKeyPair();
            const res = await api.e2eeIdentityPut({
                signing_key: toBase64(pair.publicKey),
            });
            await register(me, { ...pair, version: res.data.version }, name);
            refresh();
        },
        [api, me, refresh, register],
    );

    const registerAgain = React.useCallback(
        async (name: string) => {
            if (!me) return;
            const secrets = await (await store()).load(me);
            if (!secrets) throw new Error('no identity on this device');
            await register(me, secrets.identity, name);
            refresh();
        },
        [me, refresh, register, store],
    );

    const revoke = React.useCallback(
        async (id: string) => {
            await api.e2eeDevicesIdDelete(id);
            refresh();
        },
        [api, refresh],
    );

    const startLink = React.useCallback(
        async (name: string): Promise<ILinkSession> => {
            if (!me) throw new Error('signed out');
            const keys = newLinkKeyPair();
            const res = await api.e2eeLinksPost({
                public_key: toBase64(keys.publicKey),
            });
            const link = res.data;
            let cancelled = false;
            const done = (async () => {
                for (;;) {
                    if (cancelled) throw new Error('cancelled');
                    await new Promise((r) => setTimeout(r, LINK_POLL_MS));
                    if (cancelled) throw new Error('cancelled');
                    const state = await api.e2eeLinksIdGet(link.id);
                    if (!state.data.answered) continue;
                    const sealed = await api.e2eeLinksIdConsumePost(link.id);
                    const payload = JSON.parse(
                        new TextDecoder().decode(
                            openFromLink(fromBase64(sealed.data.payload), keys),
                        ),
                    ) as ILinkPayload;
                    const pair = signingKeyPairOf(
                        fromBase64(payload.secret_key),
                    );
                    // Only the identity the server shows for this user.
                    const server = (await api.e2eeIdentityGet()).data;
                    if (
                        !equalBytes(
                            pair.publicKey,
                            fromBase64(server.signing_key),
                        )
                    ) {
                        throw new Error('the key sent is not your identity');
                    }
                    // The backup key comes along: this device backs up too,
                    // and reads the backup as it loads. Kept first: another
                    // tab may load as soon as the device is registered.
                    if (payload.backup) {
                        const record: IBackupRecord = {
                            key: fromBase64(payload.backup.key),
                            uploaded: { chats: {} },
                            version: payload.backup.version,
                        };
                        await (
                            await store()
                        ).saveRecord(me, BACKUP_RECORD, record);
                    }
                    await register(
                        me,
                        { ...pair, version: server.version },
                        name,
                    );
                    refresh();
                    return;
                }
            })();
            return {
                cancel: () => {
                    cancelled = true;
                },
                code: linkCode(link.id, keys.publicKey),
                done,
                expiresAt: link.expires_at,
                fingerprint: linkFingerprint(keys.publicKey),
            };
        },
        [api, me, refresh, register, store],
    );

    const readLink = React.useCallback(
        async (code: string) => {
            if (!me) throw new Error('signed out');
            const read = readLinkCode(code);
            if (!read) throw new Error('not a link code');
            const secrets = await (await store()).load(me);
            if (!secrets) throw new Error('no identity on this device');
            const backup = await (
                await store()
            ).loadRecord<IBackupRecord>(me, BACKUP_RECORD);
            const link = (await api.e2eeLinksIdGet(read.linkId)).data;
            // The key the server relays must be the one the new device shows.
            if (!equalBytes(fromBase64(link.public_key), read.publicKey)) {
                throw new Error('the link key does not match the code');
            }
            return {
                fingerprint: linkFingerprint(read.publicKey),
                send: async () => {
                    const payload: ILinkPayload = {
                        backup: backup
                            ? {
                                  key: toBase64(backup.key),
                                  version: backup.version,
                              }
                            : undefined,
                        secret_key: toBase64(secrets.identity.secretKey),
                        v: 1,
                        version: secrets.identity.version,
                    };
                    const sealed = sealToLink(
                        new TextEncoder().encode(JSON.stringify(payload)),
                        read.publicKey,
                    );
                    await api.e2eeLinksIdPut(read.linkId, {
                        payload: toBase64(sealed),
                    });
                    refresh();
                },
            };
        },
        [api, me, refresh, store],
    );

    // Registers this browser with an identity restored from a backup, once
    // checked against the one the server shows; its device id.
    const adopt = React.useCallback(
        async (
            identity: { secretKey: Uint8Array; version: number },
            name: string,
        ) => {
            if (!me) throw new Error('signed out');
            const pair = signingKeyPairOf(identity.secretKey);
            const server = (await api.e2eeIdentityGet()).data;
            if (!equalBytes(pair.publicKey, fromBase64(server.signing_key))) {
                throw new Error('the backup holds another identity');
            }
            const id = await register(
                me,
                { ...pair, version: server.version },
                name,
            );
            refresh();
            return id;
        },
        [api, me, refresh, register],
    );

    const reset = React.useCallback(
        async (name: string) => {
            if (!me) return;
            await (await store()).remove(me);
            await setUp(name);
        },
        [me, setUp, store],
    );

    const getSecrets = React.useCallback(async () => {
        if (!me) return undefined;
        return (await store()).load(me);
    }, [me, store]);

    const devices = React.useMemo<IE2EEDevice[]>(() => {
        if (!identity) return [];
        const signingKey = fromBase64(identity.signing_key);
        return identity.devices.map((d) => ({
            createdAt: d.created_at,
            current: d.id === deviceId,
            id: d.id,
            name: d.name,
            trusted: isDeviceTrusted(d, signingKey),
        }));
    }, [deviceId, identity]);

    const value = React.useMemo<IE2EEValue>(
        () => ({
            adopt,
            deviceId,
            devices,
            getSecrets,
            identityVersion: identity?.version,
            readLink,
            refresh,
            registerAgain,
            reloadDevices,
            reset,
            revoke,
            setUp,
            startLink,
            status,
        }),
        [
            adopt,
            deviceId,
            devices,
            getSecrets,
            identity?.version,
            readLink,
            refresh,
            registerAgain,
            reloadDevices,
            reset,
            revoke,
            setUp,
            startLink,
            status,
        ],
    );

    return (
        <E2EEContext.Provider value={value}>{children}</E2EEContext.Provider>
    );
}
