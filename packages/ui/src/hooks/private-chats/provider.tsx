import React from 'react';

import type { IChatEvent } from '@busypeople/lib/chats/sync';
import { fromBase64 } from '@busypeople/lib/e2ee/bytes';
import { newKeyPackages } from '@busypeople/lib/e2ee/device';
import { openMessage, sealMessage } from '@busypeople/lib/e2ee/envelope';
import { epochKey, parseEpochKey } from '@busypeople/lib/e2ee/epoch-key';
import {
    applyCommit,
    commitMembers,
    currentEpoch,
    decodeGroup,
    encodeGroup,
    groupEpoch,
    groupMembers,
    type GroupState,
    type IEpoch,
    joinFromWelcome,
    newGroup,
    ownLeaf,
} from '@busypeople/lib/e2ee/group';
import {
    isDeviceTrusted,
    readDeviceCredential,
} from '@busypeople/lib/e2ee/identity';
import {
    changedUsers,
    type IWantedDevice,
    pickKeyPackages,
    planMembership,
} from '@busypeople/lib/e2ee/membership';
import type {
    IDeviceSecrets,
    SecretsStore,
} from '@busypeople/lib/e2ee/secrets';
import { describeError } from '@busypeople/lib/error/describe';
import type {
    ChatsChatOutput as Chat,
    E2eeIdentityOutput,
} from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useBackup from '@busypeople/ui/hooks/e2ee-backup/use';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import PrivateChatsContext, {
    type IPrivateChatsValue,
    type ISealedMessage,
    type OpenResult,
    type PrivateChatState,
} from '@busypeople/ui/hooks/private-chats/context';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useTransport from '@busypeople/ui/hooks/transport/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { openSecretsStore } from '@busypeople/ui/lib/e2ee-store';

const COMMITS_PAGE = 100;
/** The server's largest page. */
const MEMBERS_PAGE = 100;
/**
 * How long a member's identity is reused: the chats checked in one pass
 * (often all of them, on load) share a member's identity instead of each
 * asking for it; a device added later is seen on the next pass. Never what a
 * device is removed on: read again first.
 */
const IDENTITY_TTL_MS = 10_000;
/** The most users the identities route reads at once. */
const IDENTITIES_PAGE = 100;
/** Tries at a commit when other devices commit first. */
const COMMIT_TRIES = 3;
/** Notices after which the devices of the chat change. */
const DEVICE_NOTICES = new Set([
    'device_added',
    'device_removed',
    'encryption_restarted',
    'security_key_changed',
]);

/** What this browser keeps of a chat's group. */
interface IGroupEntry {
    /**
     * The chat's devices digest (`/chats/sync`) when its group was last
     * made to match it: on load, the group is checked again only when the
     * digest changed.
     */
    devices?: string;
    /**
     * Read keys and members of every epoch this device was in, of every
     * generation (see `epochKey`).
     */
    epochs: Record<string, IEpoch>;
    /**
     * The generation of the group: restarted (by the server) when nobody
     * was left to add devices, the group of an older one is over.
     */
    generation: number;
    /** The group now; null while waiting to be added again. */
    state: GroupState | null;
}

/** How a group entry is stored (encrypted, see `SecretsStore`). */
interface IStoredGroup {
    devices?: string;
    epochs: Record<string, IEpoch>;
    /** None: the first (0), stored before there were generations. */
    generation?: number;
    state: null | Uint8Array;
}

function isConflict(err: unknown): boolean {
    return (
        (err as { response?: { status?: number } } | null)?.response?.status ===
        409
    );
}

/**
 * Private chats on this browser (§9 of the chats contract): keeps the MLS
 * group of each private chat it is in, joins the ones it is welcomed to,
 * follows the commits, and keeps each group matching the chat (adding the
 * trusted devices of its members, removing the rest). Messages are
 * encrypted with the read key of their epoch (decision 1a), which the
 * browser keeps for every epoch it was in, so history stays readable.
 */
export default function PrivateChatsProvider({
    children,
}: React.PropsWithChildren) {
    const { chats: chatsAPI, e2ee: e2eeAPI, serverURL } = useAPI();
    const { user } = useAuth();
    const { deviceId, getSecrets, status } = useE2EE();
    const { chats, noteReaction, noteReactionSeqs, unread } = useChats();
    const unreadRef = React.useRef(unread);
    React.useEffect(() => {
        unreadRef.current = unread;
    }, [unread]);
    const { appDomain, workspace } = useWorkspace();
    // The platform's own store of secrets, if it gives one.
    const { secrets } = useTransport();
    const { onConnected, subscribe } = useRealtime();
    const { getLogger } = useLogger();
    const { queue: queueBackup } = useBackup();
    const logger = React.useMemo(
        () => getLogger('@busypeople/ui/hooks/private-chats'),
        [getLogger],
    );
    const me = user?.id;
    const workspaceId = workspace?.id;
    const ready = status === 'ready' && !!deviceId;

    const [version, setVersion] = React.useState(0);
    const bump = React.useCallback(() => setVersion((v) => v + 1), []);
    const groups = React.useRef(new Map<string, IGroupEntry>());
    const queues = React.useRef(new Map<string, Promise<unknown>>());
    // Members' identities being read or just read, by user: see
    // IDENTITY_TTL_MS.
    const identities = React.useRef(
        new Map<
            string,
            {
                at: number;
                identity: Promise<E2eeIdentityOutput | null>;
            }
        >(),
    );
    const chatsRef = React.useRef(chats);
    React.useEffect(() => {
        chatsRef.current = chats;
    }, [chats]);

    // Another user, server or device: start again from what is stored.
    React.useEffect(() => {
        groups.current = new Map();
        queues.current = new Map();
        bump();
    }, [
        bump,
        /* effect dep */ deviceId,
        /* effect dep */ me,
        /* effect dep */ serverURL,
    ]);

    const storeRef = React.useRef<Promise<SecretsStore> | null>(null);
    const store = React.useCallback(() => {
        storeRef.current ??= openSecretsStore(
            serverURL ?? location.origin,
            appDomain,
            secrets,
        );
        return storeRef.current;
    }, [appDomain, secrets, serverURL]);

    // One task at a time per chat: commits must apply in order.
    const serial = React.useCallback(
        <T,>(chatId: string, task: () => Promise<T>): Promise<T> => {
            const previous = queues.current.get(chatId) ?? Promise.resolve();
            const next = previous.catch(() => undefined).then(task);
            queues.current.set(chatId, next);
            return next;
        },
        [],
    );

    const save = React.useCallback(
        async (chatId: string, entry: IGroupEntry) => {
            if (!me) return;
            const stored: IStoredGroup = {
                devices: entry.devices,
                epochs: entry.epochs,
                generation: entry.generation,
                state: entry.state ? encodeGroup(entry.state) : null,
            };
            await (await store()).saveRecord(me, `chat:${chatId}`, stored);
        },
        [me, store],
    );

    const load = React.useCallback(
        async (
            chatId: string,
            secrets: IDeviceSecrets,
        ): Promise<IGroupEntry> => {
            const known = groups.current.get(chatId);
            if (known) return known;
            const stored = me
                ? await (
                      await store()
                  ).loadRecord<IStoredGroup>(me, `chat:${chatId}`)
                : undefined;
            let state = stored?.state ? decodeGroup(stored.state) : null;
            // Kept from another device of this browser (revoked, new
            // identity): not in that group any more.
            if (state && secrets.device && !ownLeaf(state, secrets.device)) {
                state = null;
            }
            const entry: IGroupEntry = {
                devices: stored?.devices,
                epochs: stored?.epochs ?? {},
                generation: stored?.generation ?? 0,
                state,
            };
            groups.current.set(chatId, entry);
            // Its keys are known now: messages can be read.
            bump();
            return entry;
        },
        [bump, me, store],
    );

    // Moves the entry to a new group state, keeping its epoch's key.
    const advance = React.useCallback(
        async (chatId: string, entry: IGroupEntry, state: GroupState) => {
            entry.state = state;
            entry.epochs = {
                ...entry.epochs,
                [epochKey(entry.generation, groupEpoch(state))]:
                    await currentEpoch(state),
            };
            await save(chatId, entry);
            // A new read key: into the backup, soon.
            queueBackup(chatId);
            bump();
        },
        [bump, queueBackup, save],
    );

    // Applies the commits made since the entry's epoch. Whose devices they
    // change is read again: known from before, a device just added would be
    // removed, and one removed by mistake not added again.
    const catchUp = React.useCallback(
        async (chatId: string, entry: IGroupEntry) => {
            if (!workspaceId) return;
            for (;;) {
                if (!entry.state) return;
                const from = groupEpoch(entry.state);
                const page = (
                    await chatsAPI.chatsIdMlsCommitsGet(
                        workspaceId,
                        chatId,
                        from,
                        COMMITS_PAGE,
                    )
                ).data.list;
                for (const commit of page) {
                    if (!entry.state) return;
                    // Another generation's: this group is over, the new
                    // one's welcome (or founding) waits.
                    if ((commit.generation ?? 0) !== entry.generation) {
                        entry.state = null;
                        await save(chatId, entry);
                        bump();
                        return;
                    }
                    if (commit.epoch !== groupEpoch(entry.state)) continue;
                    try {
                        const next = await applyCommit(
                            entry.state,
                            commit.commit,
                        );
                        const changed = changedUsers(
                            groupMembers(entry.state),
                            groupMembers(next),
                        );
                        if (changed.size) {
                            for (const id of changed) {
                                identities.current.delete(id);
                            }
                            // Maybe not matching the chat any more.
                            entry.devices = undefined;
                        }
                        await advance(chatId, entry, next);
                    } catch (err) {
                        // Removed from the group, or out of step: wait to be
                        // added again.
                        logger.info('left a chat group', {
                            chat: chatId,
                            epoch: commit.epoch,
                            ...describeError(err),
                        });
                        entry.state = null;
                        await save(chatId, entry);
                        bump();
                        return;
                    }
                }
                if (page.length < COMMITS_PAGE) return;
            }
        },
        [advance, bump, chatsAPI, logger, save, workspaceId],
    );

    // Members' identities (null: none yet, added once they have one): the
    // ones read in the last IDENTITY_TTL_MS reused, the others read
    // together, IDENTITIES_PAGE at a time. Rejects when one can't be read:
    // that isn't having none, which takes a member's devices out of a group.
    const readIdentities = React.useCallback(
        async (
            userIds: string[],
        ): Promise<Map<string, E2eeIdentityOutput | null>> => {
            const now = Date.now();
            const stale = userIds.filter((id) => {
                const cached = identities.current.get(id);
                return !cached || now - cached.at > IDENTITY_TTL_MS;
            });
            for (let i = 0; i < stale.length; i += IDENTITIES_PAGE) {
                const asked = stale.slice(i, i + IDENTITIES_PAGE);
                const batch = e2eeAPI
                    .e2eeUsersIdentitiesGet(asked)
                    .then(
                        (res) =>
                            new Map(res.data.list.map((id) => [id.user, id])),
                    );
                for (const id of asked) {
                    const reading = {
                        at: now,
                        // Left out of the answer: no identity yet.
                        identity: batch.then((found) => found.get(id) ?? null),
                    };
                    identities.current.set(id, reading);
                    // A failure isn't kept: read again on the next pass.
                    reading.identity.catch(() => {
                        if (identities.current.get(id) === reading) {
                            identities.current.delete(id);
                        }
                    });
                }
            }
            const read = await Promise.all(
                userIds.map(
                    async (id) =>
                        [
                            id,
                            (await identities.current.get(id)?.identity) ??
                                null,
                        ] as const,
                ),
            );
            return new Map(read);
        },
        [e2eeAPI],
    );

    // The devices that should be in a chat: the trusted ones of its
    // members, pending or not.
    const wantedDevices = React.useCallback(
        async (chatId: string): Promise<IWantedDevice[]> => {
            if (!workspaceId) return [];
            const users = new Set<string>();
            for (let offset = 0; ; offset += MEMBERS_PAGE) {
                const page = (
                    await chatsAPI.chatsIdMembersGet(
                        workspaceId,
                        chatId,
                        `items=${offset}-${offset + MEMBERS_PAGE - 1}`,
                    )
                ).data.list;
                for (const m of page) users.add(m.user);
                if (page.length < MEMBERS_PAGE) break;
            }
            const known = await readIdentities([...users]);
            const wanted: IWantedDevice[] = [];
            for (const userId of users) {
                const identity = known.get(userId);
                if (!identity) continue;
                const signingKey = fromBase64(identity.signing_key);
                for (const device of identity.devices) {
                    if (!isDeviceTrusted(device, signingKey)) continue;
                    const read = readDeviceCredential(
                        fromBase64(device.credential),
                    );
                    if (!read) continue;
                    wanted.push({
                        deviceId: device.id,
                        deviceKey: read.devicePublicKey,
                        userId,
                    });
                }
            }
            return wanted;
        },
        [chatsAPI, readIdentities, workspaceId],
    );

    // Makes the group match the chat: one commit adding and removing
    // devices, retried when another device committed first. `force`: a
    // commit even with nothing to change (a group just started: the first
    // commit is what makes it the chat's).
    // Whether it matches it at the end. Rejects, the group unchanged, when
    // the devices that should be in it can't be read.
    const maintain = React.useCallback(
        async (
            chatId: string,
            entry: IGroupEntry,
            force = false,
        ): Promise<boolean> => {
            if (!workspaceId || !deviceId) return false;
            for (let attempt = 0; attempt < COMMIT_TRIES; attempt++) {
                if (!entry.state) return false;
                const members = groupMembers(entry.state);
                let plan = planMembership(members, await wantedDevices(chatId));
                if (plan.remove.length) {
                    // Maybe devices added since their owner's identity was
                    // read: nothing is removed without reading it again.
                    for (const m of members) {
                        if (plan.remove.includes(m.leaf)) {
                            identities.current.delete(m.userId);
                        }
                    }
                    plan = planMembership(members, await wantedDevices(chatId));
                }
                const claimed = plan.add.length
                    ? (
                          await e2eeAPI.e2eeKeyPackagesClaimPost({
                              users: [
                                  ...new Set(plan.add.map((d) => d.userId)),
                              ],
                          })
                      ).data.list
                    : [];
                const picked = pickKeyPackages(plan.add, claimed);
                if (!picked.length && !plan.remove.length && !force) {
                    return true;
                }
                const commit = await commitMembers(entry.state, {
                    add: picked.map((p) => p.keyPackage),
                    remove: plan.remove,
                });
                try {
                    await chatsAPI.chatsIdMlsCommitsPost(workspaceId, chatId, {
                        commit: commit.commit,
                        device: deviceId,
                        epoch: commit.epoch,
                        generation: entry.generation,
                        welcomes: commit.welcome
                            ? picked.map((p) => ({
                                  device: p.device.deviceId,
                                  welcome: commit.welcome!,
                              }))
                            : [],
                    });
                } catch (err) {
                    if (!isConflict(err)) throw err;
                    await catchUp(chatId, entry);
                    continue;
                }
                await advance(chatId, entry, commit.state);
                logger.info('chat group updated', {
                    added: picked.length,
                    chat: chatId,
                    epoch: groupEpoch(commit.state),
                    removed: plan.remove.length,
                });
                return true;
            }
            return false;
        },
        [
            advance,
            catchUp,
            chatsAPI,
            deviceId,
            e2eeAPI,
            logger,
            wantedDevices,
            workspaceId,
        ],
    );

    // Joins the groups this device was welcomed to.
    const joinWelcomes = React.useCallback(async () => {
        if (!workspaceId || !deviceId || !me) return;
        const welcomes = (
            await chatsAPI.chatsMlsWelcomesGet(workspaceId, deviceId)
        ).data.list;
        for (const welcome of welcomes) {
            await serial(welcome.chat, async () => {
                const secrets = await getSecrets();
                if (!secrets) return;
                const entry = await load(welcome.chat, secrets);
                const generation = welcome.generation ?? 0;
                try {
                    // An older generation's: that group is over.
                    if (generation < entry.generation) {
                        throw new Error('welcome of an older generation');
                    }
                    const joined = await joinFromWelcome(
                        welcome.welcome,
                        secrets.keyPackages,
                    );
                    entry.generation = generation;
                    await advance(welcome.chat, entry, joined.state);
                    // A one-time key package is used up.
                    if (!joined.used.lastResort) {
                        await (
                            await store()
                        ).save({
                            ...secrets,
                            keyPackages: secrets.keyPackages.filter(
                                (p) => p.encoded !== joined.used.encoded,
                            ),
                        });
                    }
                    await catchUp(welcome.chat, entry);
                } catch (err) {
                    logger.warn('could not join a chat group', {
                        chat: welcome.chat,
                        ...describeError(err),
                    });
                }
                await chatsAPI.chatsMlsWelcomesWelcomeIdDelete(
                    workspaceId,
                    welcome.id,
                    deviceId,
                );
            });
        }
    }, [
        advance,
        catchUp,
        chatsAPI,
        deviceId,
        getSecrets,
        load,
        logger,
        me,
        serial,
        store,
        workspaceId,
    ]);

    // Brings a chat's group up to date: creates it (`found`: its creator's
    // device that opened it, at epoch 0), follows the commits, then makes
    // it match the chat. Only the device that opened it founds it: the
    // creator's other devices, told of the chat, would found rival groups.
    // A group restarted (a new generation) is started by whoever may: the
    // member the server made active, or, nobody active, the first pending
    // member whose commit gets in. A group started here is the chat's once
    // its first commit is in; refused (another came first, or not this
    // device's to start), it's dropped, and this device waits to be added.
    // With `digest` (its devices digest, on load), it's made to match only
    // when the digest changed since it last matched.
    const sync = React.useCallback(
        (chat: Chat, found = false, digest?: string) =>
            serial(chat.id, async () => {
                if (!me) return;
                const secrets = await getSecrets();
                if (!secrets?.device) return;
                const entry = await load(chat.id, secrets);
                const generation = chat.mls_generation ?? 0;
                if (generation > entry.generation) {
                    // Restarted: the old group is over, its keys kept.
                    entry.generation = generation;
                    entry.state = null;
                    entry.devices = undefined;
                    await save(chat.id, entry);
                    bump();
                }
                const pending = !!chat.membership?.pending;
                // Pending with a group at epoch 0: one this device started
                // whose first commit never got in (a welcome joins later
                // than 0). Not the chat's: started again below.
                if (
                    pending &&
                    entry.state &&
                    groupEpoch(entry.state) === 0 &&
                    generation > 0
                ) {
                    delete entry.epochs[epochKey(generation, 0)];
                    entry.state = null;
                    await save(chat.id, entry);
                }
                let started = false;
                if (
                    found &&
                    !entry.state &&
                    !chat.mls_epoch &&
                    (generation > 0 || (chat.created_by === me && !pending))
                ) {
                    const [own] = await newKeyPackages(me, secrets.device, 1);
                    await advance(chat.id, entry, await newGroup(chat.id, own));
                    started = true;
                }
                const had = !!entry.state;
                // Commits are only listed to active members: pending, there's
                // nothing to follow (a group just started posts its first).
                if (!pending) await catchUp(chat.id, entry);
                const checked = !!digest && entry.devices === digest;
                if (started) {
                    const taken =
                        !!entry.state &&
                        (await maintain(chat.id, entry, true).catch(
                            (err: unknown) => {
                                logger.warn('could not start a chat group', {
                                    chat: chat.id,
                                    ...describeError(err),
                                });
                                return false;
                            },
                        ));
                    if (!taken) {
                        // Its key isn't the chat's: forgotten.
                        delete entry.epochs[epochKey(generation, 0)];
                        entry.state = null;
                        await save(chat.id, entry);
                        bump();
                    }
                } else if (entry.state && !pending && !checked) {
                    const matches = await maintain(chat.id, entry);
                    if (matches && digest && entry.devices !== digest) {
                        entry.devices = digest;
                        await save(chat.id, entry);
                    }
                }
                // Out of the group now (another device's group won the
                // race to found it): that device's welcome waits.
                return had && !entry.state;
            })
                .then((left) => {
                    if (left) void joinWelcomes().catch(() => undefined);
                })
                .catch((err: unknown) =>
                    logger.warn('could not update a chat group', {
                        chat: chat.id,
                        ...describeError(err),
                    }),
                ),
        [
            advance,
            catchUp,
            getSecrets,
            joinWelcomes,
            load,
            logger,
            bump,
            maintain,
            me,
            save,
            serial,
        ],
    );

    // A message that only carries someone else's reaction: what it says.
    const reactionOf = React.useCallback(
        (
            chatId: string,
            message: {
                author?: null | string;
                ciphertext?: string;
                epoch?: null | number;
                generation?: null | number;
                id: string;
                thread_root?: null | string;
            },
        ) => {
            const entry = groups.current.get(chatId);
            if (
                !entry ||
                !message.ciphertext ||
                message.epoch == null ||
                !message.author ||
                message.author === me
            ) {
                return null;
            }
            const read = openMessage(
                {
                    chatId,
                    epoch: message.epoch,
                    messageId: message.id,
                    senderId: message.author,
                },
                entry.epochs[epochKey(message.generation ?? 0, message.epoch)],
                message.ciphertext,
            );
            return 'content' in read ? (read.content.reaction ?? null) : null;
        },
        [me],
    );

    // The unread messages of a private chat that only carry reactions, so
    // they aren't counted (after its keys are loaded).
    const scanUnread = React.useCallback(
        async (chat: Chat) => {
            const counts = unreadRef.current.get(chat.id);
            if (!workspaceId || !counts?.unread) return;
            const page = (
                await chatsAPI.chatsIdMessagesGet(
                    workspaceId,
                    chat.id,
                    undefined,
                    counts.last_read_seq,
                    undefined,
                    COMMITS_PAGE,
                )
            ).data.list;
            noteReactionSeqs(
                chat.id,
                page
                    .filter((m) => !m.thread_root && reactionOf(chat.id, m))
                    .map((m) => m.seq),
            );
        },
        [chatsAPI, noteReactionSeqs, reactionOf, workspaceId],
    );

    // On start: what this device was welcomed to.
    React.useEffect(() => {
        if (!ready || !workspaceId) return;
        void joinWelcomes().catch((err: unknown) =>
            logger.debug('could not read welcomes', describeError(err)),
        );
    }, [joinWelcomes, logger, ready, workspaceId]);

    // Every private chat of the list, once, as it shows up there (on start,
    // or created since, here or on another device).
    const seen = React.useRef(new Set<string>());
    React.useEffect(() => {
        seen.current = new Set();
    }, [
        /* effect dep */ deviceId,
        /* effect dep */ me,
        /* effect dep */ workspaceId,
    ]);
    // Back after a cut: the encryption's changes never come again. What this
    // device was welcomed to, then every chat again, once the list and its
    // devices digests (both read again too) are the new ones.
    const stale = React.useRef<null | {
        chats: typeof chats;
        unread: typeof unread;
    }>(null);
    React.useEffect(() => {
        if (!ready || !workspaceId) return;
        return onConnected(({ reconnected }) => {
            if (!reconnected) return;
            stale.current = {
                chats: chatsRef.current,
                unread: unreadRef.current,
            };
            void joinWelcomes().catch((err: unknown) =>
                logger.debug('could not read welcomes', describeError(err)),
            );
        });
    }, [joinWelcomes, logger, onConnected, ready, workspaceId]);
    React.useEffect(() => {
        if (!ready || !workspaceId) return;
        if (
            stale.current &&
            stale.current.chats !== chats &&
            stale.current.unread !== unread
        ) {
            stale.current = null;
            seen.current = new Set();
        }
        for (const chat of chats.values()) {
            if (chat.visibility !== 'private' || seen.current.has(chat.id)) {
                continue;
            }
            // Its devices digest first (`/chats/sync`, read with the list).
            const counts = unread.get(chat.id);
            if (!counts) continue;
            seen.current.add(chat.id);
            void sync(chat, false, counts.devices).then(() =>
                scanUnread(chat).catch((err: unknown) =>
                    logger.debug('could not read unread reactions', {
                        chat: chat.id,
                        ...describeError(err),
                    }),
                ),
            );
        }
    }, [chats, logger, ready, scanUnread, sync, unread, workspaceId]);

    // Follows the changes of private chats.
    React.useEffect(() => {
        if (!ready || !workspaceId) return;
        return subscribe((frame) => {
            if (
                frame.type !== 'chat.event' ||
                frame.workspace !== workspaceId ||
                !frame.chat
            ) {
                return;
            }
            const chat = chatsRef.current.get(frame.chat);
            const event = frame.data as IChatEvent<{
                author?: null | string;
                ciphertext?: string;
                epoch?: null | number;
                generation?: null | number;
                id: string;
                kind?: string;
                payload?: { event?: string };
                seq: number;
                thread_root?: null | string;
                users?: string[];
            }>;
            switch (event.type) {
                case 'chat.created':
                case 'mls.commit':
                    // Maybe this device was just added.
                    if (!chat || !groups.current.get(chat.id)?.state) {
                        void joinWelcomes().catch(() => undefined);
                    }
                    if (chat?.visibility === 'private') void sync(chat);
                    return;
                case 'member.joined':
                case 'member.left':
                    if (chat?.visibility === 'private') void sync(chat);
                    return;
                case 'mls.reset': {
                    // Its group restarted: maybe this device founds the new
                    // one (the list may not know of it yet).
                    const generation = (
                        event.data as { generation?: unknown } | undefined
                    )?.generation;
                    if (chat?.visibility !== 'private') return;
                    void sync(
                        typeof generation === 'number'
                            ? {
                                  ...chat,
                                  mls_epoch: 0,
                                  mls_generation: generation,
                              }
                            : chat,
                        true,
                    );
                    return;
                }
                case 'member.updated':
                    // Roles or pending states (`users`), not someone's own
                    // preferences or read position.
                    if (
                        chat?.visibility === 'private' &&
                        Array.isArray(event.data?.users)
                    ) {
                        void sync(chat);
                    }
                    return;
                case 'message.created': {
                    if (chat?.visibility !== 'private' || !event.data) return;
                    if (
                        event.data.kind === 'system' &&
                        DEVICE_NOTICES.has(event.data.payload?.event ?? '')
                    ) {
                        void sync(chat);
                        return;
                    }
                    // Someone else's reaction: noted on the chat, and not
                    // counted as a new message.
                    const reaction = reactionOf(chat.id, event.data);
                    if (!reaction) return;
                    if (!event.data.thread_root) {
                        noteReactionSeqs(chat.id, [event.data.seq]);
                    }
                    if (reaction.on) noteReaction(chat.id, reaction.emoji);
                    return;
                }
            }
        });
    }, [
        joinWelcomes,
        noteReaction,
        noteReactionSeqs,
        reactionOf,
        ready,
        subscribe,
        sync,
        workspaceId,
    ]);

    const chatState = React.useCallback(
        (chatId: string): PrivateChatState => {
            if (status === 'loading') return 'loading';
            if (!ready) return 'unavailable';
            const entry = groups.current.get(chatId);
            if (!entry) return 'loading';
            return entry.state ? 'ready' : 'waiting';
        },
        // `version`: entries changed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [ready, status, version],
    );

    const open = React.useCallback(
        (chatId: string, message: ISealedMessage): OpenResult => {
            const entry = groups.current.get(chatId);
            if (!entry) return { failure: 'loading' };
            if (!message.ciphertext || !message.user) {
                return { failure: 'invalid' };
            }
            // No epoch (an edit history's older versions): the keys at
            // hand, each tried with its own epoch, which the ciphertext
            // binds.
            if (message.epoch == null) {
                for (const [key, keys] of Object.entries(entry.epochs)) {
                    const at = parseEpochKey(key);
                    if (!at) continue;
                    const read = openMessage(
                        {
                            chatId,
                            epoch: at.epoch,
                            messageId: message.id,
                            senderId: message.user,
                        },
                        keys,
                        message.ciphertext,
                    );
                    if ('content' in read) return read;
                }
                return { failure: 'missing-key' };
            }
            return openMessage(
                {
                    chatId,
                    epoch: message.epoch,
                    messageId: message.id,
                    senderId: message.user,
                },
                entry.epochs[epochKey(message.generation ?? 0, message.epoch)],
                message.ciphertext,
            );
        },
        // `version`: keys learned.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [version],
    );

    const seal = React.useCallback<IPrivateChatsValue['seal']>(
        (chatId, messageId, content) =>
            serial(chatId, async () => {
                const secrets = await getSecrets();
                const entry = secrets ? await load(chatId, secrets) : undefined;
                if (!secrets?.device || !entry?.state) {
                    throw new Error('not in this chat group');
                }
                // Sends at the chat's latest epoch.
                await catchUp(chatId, entry);
                if (!entry.state) throw new Error('not in this chat group');
                // People of the chat missing from the group (just created,
                // just joined): add them first, or they could never read it.
                const chat = chatsRef.current.get(chatId);
                const users = new Set(
                    groupMembers(entry.state).map((m) => m.userId),
                );
                if (chat && users.size < chat.members_count) {
                    await maintain(chatId, entry).catch((err: unknown) =>
                        logger.debug('could not add the missing members', {
                            chat: chatId,
                            ...describeError(err),
                        }),
                    );
                }
                if (!entry.state) throw new Error('not in this chat group');
                const epoch = groupEpoch(entry.state);
                const { generation } = entry;
                return {
                    ciphertext: sealMessage(
                        { chatId, epoch, messageId },
                        entry.epochs[epochKey(generation, epoch)].key,
                        content,
                        secrets.device,
                    ),
                    epoch,
                    generation,
                };
            }),
        [catchUp, getSecrets, load, logger, maintain, serial],
    );

    const recover = React.useCallback(
        async (chatId: string) => {
            if (!workspaceId) return;
            const chat = (await chatsAPI.chatsIdGet(workspaceId, chatId))
                .data as Chat;
            // Added to the new group, or to start it.
            await joinWelcomes().catch(() => undefined);
            await sync(chat, true);
        },
        [chatsAPI, joinWelcomes, sync, workspaceId],
    );

    const watch = React.useCallback(
        (chat: Chat) => {
            if (!ready || chat.visibility !== 'private') {
                return () => undefined;
            }
            // Not in its group yet: maybe welcomed since.
            const joining = groups.current.get(chat.id)?.state
                ? Promise.resolve()
                : joinWelcomes().catch(() => undefined);
            // Opened here: this device may found its group.
            void joining.then(() => sync(chat, true));
            return () => undefined;
        },
        [joinWelcomes, ready, sync],
    );

    const value = React.useMemo<IPrivateChatsValue>(
        () => ({ chatState, open, recover, seal, version, watch }),
        [chatState, open, recover, seal, version, watch],
    );

    return (
        <PrivateChatsContext.Provider value={value}>
            {children}
        </PrivateChatsContext.Provider>
    );
}
