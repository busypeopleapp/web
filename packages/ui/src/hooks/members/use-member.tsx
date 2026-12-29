import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { shownNames } from '@busypeople/lib/members/naming';
import {
    applyMemberUpdate,
    type IUpdatableMember,
    type IWorkspaceMemberUpdated,
} from '@busypeople/lib/members/updates';
import type {
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import { memberLabel } from '@busypeople/ui/lib/member';

import type { Logger } from 'tslog';

/**
 * Interval between batch flushes of pending member lookups. New ids that
 * mount during a tick wait until the next tick, so a screen that mounts many
 * `<User>` components within a frame resolves them all with a single batch
 * request.
 */
const FLUSH_INTERVAL_MS = 1000;

/**
 * Server-side cap on ids per `workspacesMembersBatchGet` call. Pending ids
 * past this limit wait for subsequent ticks.
 */
const MAX_BATCH_SIZE = 50;

/**
 * Synchronous cache of resolved workspace members keyed by
 * `workspaceId|userId`. Populated by every successful batch response and read
 * synchronously on `<User>` mount so cached entries render without a flash.
 *
 * Entries live for the lifetime of the page; there's no TTL because workspace
 * membership rarely changes during a session and a stale name is preferable
 * to a flicker. The live changes keep them current; when some were missed,
 * they are {@link staleMembers}.
 */
const memberCache = new Map<string, WorkspacesWorkspaceMemberOutput>();

/**
 * Cached members whose changes may have been missed, keyed like
 * {@link memberCache}: still shown, and read again when shown.
 */
const staleMembers = new Set<string>();

/**
 * How many times each member was marked stale: an answer asked for before
 * the last time may be older than the change, and leaves it stale.
 */
const staleMarks = new Map<string, number>();

function markStale(key: string): void {
    staleMembers.add(key);
    staleMarks.set(key, (staleMarks.get(key) ?? 0) + 1);
}

/**
 * Former members, keyed like {@link memberCache}: ids a batch answered
 * without (their data erased from the workspace), or named by a
 * `workspace.member_erased` frame. Shown as "Former member" at once, never
 * looked up again.
 */
const formerMembers = new Set<string>();

/**
 * A lookup's answer: the member, or `null` with `former` set when the
 * workspace no longer knows the id (a former member), or `null` alone when
 * the lookup failed (network, server).
 */
type Resolver = (
    member: WorkspacesWorkspaceMemberOutput | null,
    former: boolean,
) => void;

/**
 * Per-workspace pending lookup state. Stored on the side of the cache so a
 * batch can be issued without enumerating React subscribers.
 */
interface IWorkspacePending {
    /** Last `WorkspacesApi` seen for this workspace. */
    api: WorkspacesApi;
    /** Last logger seen for this workspace, for failed batches. */
    logger: Logger<unknown>;
    /** Pending user ids → set of resolvers waiting on each id. */
    waiting: Map<string, Set<Resolver>>;
}

const pendingByWorkspace = new Map<string, IWorkspacePending>();
let flushTimer: ReturnType<typeof setInterval> | null = null;

function cacheKey(workspaceId: string, userId: string): string {
    return `${workspaceId}|${userId}`;
}

function getCachedMember(
    workspaceId: string,
    userId: string,
): WorkspacesWorkspaceMemberOutput | null {
    return memberCache.get(cacheKey(workspaceId, userId)) ?? null;
}

/** Whether a member must be asked for: not known, or maybe changed since. */
function needsLookup(workspaceId: string, userId: string): boolean {
    const key = cacheKey(workspaceId, userId);
    return !memberCache.has(key) || staleMembers.has(key);
}

function isFormerMember(workspaceId: string, userId: string): boolean {
    return formerMembers.has(cacheKey(workspaceId, userId));
}

type ErasedListener = (workspaceId: string, userId: string) => void;

/** Those showing members, told when one's data is erased. */
const erasedListeners = new Set<ErasedListener>();

/**
 * A member's data was erased from the workspace (the
 * `workspace.member_erased` frame): out of the cache for good, a former
 * member from now on, and those showing members are told.
 */
export function eraseMember(workspaceId: string, userId: string): void {
    const key = cacheKey(workspaceId, userId);
    memberCache.delete(key);
    staleMembers.delete(key);
    formerMembers.add(key);
    for (const listener of erasedListeners) listener(workspaceId, userId);
}

/**
 * Calls `listener` with each member whose data is erased, while mounted:
 * to drop them from a list a page read itself, or show their items as a
 * former member's.
 */
export function useMemberErased(listener: ErasedListener): void {
    const latest = React.useRef(listener);
    React.useEffect(() => {
        latest.current = listener;
    });
    React.useEffect(() => {
        const relay: ErasedListener = (workspaceId, userId) =>
            latest.current(workspaceId, userId);
        erasedListeners.add(relay);
        return () => {
            erasedListeners.delete(relay);
        };
    }, []);
}

type UpdateListener = (
    workspaceId: string,
    update: IWorkspaceMemberUpdated,
) => void;

/** Those showing members, told when one changes. */
const updateListeners = new Set<UpdateListener>();

/**
 * A member's names or position changed (the `workspace.member.updated`
 * frame): the cache takes them, and those showing members are told. A
 * bot's integration may have changed too: it is read again when shown.
 */
export function updateMember(
    workspaceId: string,
    update: IWorkspaceMemberUpdated,
): void {
    const key = cacheKey(workspaceId, update.user);
    const cached = memberCache.get(key);
    if (cached) memberCache.set(key, applyMemberUpdate(cached, update));
    // Even when not known yet: its lookup may be on its way.
    if (update.bot) markStale(key);
    for (const listener of updateListeners) listener(workspaceId, update);
}

/** Calls `listener` with each member change, while mounted. */
export function useMemberUpdates(listener: UpdateListener): void {
    const latest = React.useRef(listener);
    React.useEffect(() => {
        latest.current = listener;
    });
    React.useEffect(() => {
        const relay: UpdateListener = (workspaceId, update) =>
            latest.current(workspaceId, update);
        updateListeners.add(relay);
        return () => {
            updateListeners.delete(relay);
        };
    }, []);
}

/**
 * For members a page read itself (a list, a team): the same member with
 * the changes made since, as the workspace shows them (without the
 * civility or nickname it doesn't use).
 */
export function useUpdatedMembers(
    workspaceId: string | undefined,
): <T extends IUpdatableMember & { user_id: string }>(member: T) => T {
    const [updates, setUpdates] = React.useState<
        ReadonlyMap<string, IWorkspaceMemberUpdated>
    >(() => new Map());
    // Read again by the page, when some were missed: nothing older on top.
    const round = useMembersRound(workspaceId);
    React.useEffect(() => {
        setUpdates((current) => (current.size ? new Map() : current));
    }, [/* effect dep */ round]);
    // And without the names the workspace doesn't use.
    const shown = useShownMember();
    useMemberUpdates((workspace, update) => {
        if (workspace !== workspaceId) return;
        setUpdates((current) => new Map(current).set(update.user, update));
    });
    return (member) => {
        const update = updates.get(member.user_id);
        return shown(update ? applyMemberUpdate(member, update) : member);
    };
}

/**
 * Those showing members, told when they must be read again: one of them, or
 * all of the workspace's.
 */
const refreshListeners = new Set<
    (workspaceId: string, userId?: string) => void
>();

/**
 * Changes of a workspace's members were missed: those shown are read again
 * now, the others when next shown. Until then, they stay as they were.
 */
export function refreshMembers(workspaceId: string): void {
    for (const key of memberCache.keys()) {
        if (key.startsWith(`${workspaceId}|`)) markStale(key);
    }
    for (const listener of refreshListeners) listener(workspaceId);
}

/**
 * One member may have changed without a frame that says so (a bot whose
 * integration was removed): read again now if shown, else when next shown.
 */
export function refreshMember(workspaceId: string, userId: string): void {
    markStale(cacheKey(workspaceId, userId));
    for (const listener of refreshListeners) listener(workspaceId, userId);
}

/**
 * A number that grows each time the workspace's members are read again, or
 * one of `ids` (comma-separated) is.
 */
function useMembersRound(workspaceId: string | undefined, ids = ''): number {
    const [round, setRound] = React.useState(0);
    React.useEffect(() => {
        const listener = (workspace: string, user?: string) => {
            if (
                workspace === workspaceId &&
                (!user || ids.split(',').includes(user))
            ) {
                setRound((r) => r + 1);
            }
        };
        refreshListeners.add(listener);
        return () => {
            refreshListeners.delete(listener);
        };
    }, [ids, workspaceId]);
    return round;
}

function hasPendingWork(): boolean {
    for (const { waiting } of pendingByWorkspace.values()) {
        if (waiting.size > 0) {
            return true;
        }
    }
    return false;
}

function ensureFlushTimer(): void {
    if (flushTimer !== null) {
        return;
    }
    flushTimer = setInterval(flushPending, FLUSH_INTERVAL_MS);
}

function stopFlushTimerIfIdle(): void {
    if (flushTimer !== null && !hasPendingWork()) {
        clearInterval(flushTimer);
        flushTimer = null;
    }
}

function flushPending(): void {
    for (const [workspaceId, pending] of pendingByWorkspace.entries()) {
        if (pending.waiting.size === 0) {
            continue;
        }
        // Take up to MAX_BATCH_SIZE ids this tick; leftovers stay in the
        // queue and ride along on the next tick.
        const batch = new Map<string, Set<Resolver>>();
        for (const [uid, resolvers] of pending.waiting.entries()) {
            if (batch.size >= MAX_BATCH_SIZE) {
                break;
            }
            batch.set(uid, resolvers);
        }
        for (const uid of batch.keys()) {
            pending.waiting.delete(uid);
        }
        const ids = [...batch.keys()];
        const marks = new Map(
            ids.map((id) => [id, staleMarks.get(cacheKey(workspaceId, id))]),
        );
        pending.api
            .workspacesMembersBatchGet(workspaceId, ids)
            .then((res) => {
                const byId = new Map<string, WorkspacesWorkspaceMemberOutput>();
                for (const m of res.data.list) {
                    byId.set(m.user_id, m);
                    const key = cacheKey(workspaceId, m.user_id);
                    memberCache.set(key, m);
                    // Changed since asked: still to be read again.
                    if (staleMarks.get(key) === marks.get(m.user_id)) {
                        staleMembers.delete(key);
                    }
                }
                for (const [uid, resolvers] of batch.entries()) {
                    const member = byId.get(uid) ?? null;
                    // Left out of the answer: a former member (a removed
                    // one still comes back, marked removed).
                    if (!member) {
                        // Known until now: whoever shows them is told.
                        if (getCachedMember(workspaceId, uid)) {
                            eraseMember(workspaceId, uid);
                        }
                        formerMembers.add(cacheKey(workspaceId, uid));
                    }
                    for (const resolver of resolvers) {
                        resolver(member, !member);
                    }
                }
            })
            .catch((err: unknown) => {
                pending.logger.debug(
                    'failed to load workspace members, shown as unknown',
                    {
                        error: describeError(err),
                        userIds: ids,
                        workspaceId,
                    },
                );
                for (const resolvers of batch.values()) {
                    for (const resolver of resolvers) {
                        resolver(null, false);
                    }
                }
            });
    }
    stopFlushTimerIfIdle();
}

/**
 * Adds a resolver to the per-workspace wait list for `userId`. Returns a
 * cancellation function that removes the resolver if the component unmounts
 * before the next batch tick fires.
 */
function queueMember(
    api: WorkspacesApi,
    workspaceId: string,
    userId: string,
    resolver: Resolver,
    logger: Logger<unknown>,
): () => void {
    let pending = pendingByWorkspace.get(workspaceId);
    if (!pending) {
        pending = { api, logger, waiting: new Map() };
        pendingByWorkspace.set(workspaceId, pending);
    } else {
        // Refresh API in case the caller's instance changed (e.g. after a
        // token rotation rebuilds the axios client).
        pending.api = api;
        pending.logger = logger;
    }
    let resolvers = pending.waiting.get(userId);
    if (!resolvers) {
        resolvers = new Set();
        pending.waiting.set(userId, resolvers);
    }
    resolvers.add(resolver);
    ensureFlushTimer();
    return () => {
        resolvers.delete(resolver);
        if (resolvers.size === 0) {
            pending.waiting.delete(userId);
        }
        stopFlushTimerIfIdle();
    };
}

/**
 * A member to name: its name fields, whether it was removed, and whether
 * it is a bot.
 */
type NamedMember = Parameters<typeof memberLabel>[0] & {
    kind?: string;
    removed?: boolean;
};

/**
 * A member as the workspace shows them: without the civility or nickname
 * it doesn't use (the values stay stored, and come back when it does).
 */
export function useShownMember(): <
    T extends { nickname?: null | string; title?: null | string },
>(
    member: T,
) => T {
    const { members: naming } = useWorkspaceSettings();
    return React.useCallback((member) => shownNames(member, naming), [naming]);
}

/**
 * Names members: "Deleted user" for one removed from the workspace (the
 * author of messages, tasks or events stays), else nickname → first and
 * last name → email, leaving out what the workspace doesn't use. A bot
 * keeps its name once removed: its badge says it was.
 */
export function useMemberDisplayName(): (m: NamedMember) => string {
    const { __ } = useI18N();
    const shown = useShownMember();
    return React.useCallback(
        (m: NamedMember) =>
            m.removed && m.kind !== 'bot'
                ? __('Deleted user')
                : memberLabel(shown(m)),
        [__, shown],
    );
}

/**
 * Names a member a reference resolved (a chip, a quote, a notification's
 * actor) as {@link useMemberDisplayName} does, but by their name even once
 * removed from the workspace: what shows them says so on its own.
 */
export function useResolvedMemberName(): (m: NamedMember) => string {
    const displayName = useMemberDisplayName();
    return React.useCallback(
        (m: NamedMember) => displayName({ ...m, removed: false }),
        [displayName],
    );
}

/**
 * Names a member read through {@link useMembers}: "…" while loading,
 * "Former member" when the workspace can't give them (their data erased),
 * else as {@link useMemberDisplayName} does.
 */
export function useMemberName(): (
    member: NamedMember | null | undefined,
) => string {
    const { __ } = useI18N();
    const displayName = useMemberDisplayName();
    return React.useCallback(
        (member) => {
            if (member === undefined) return '…';
            return member ? displayName(member) : __('Former member');
        },
        [__, displayName],
    );
}

/**
 * Loads a workspace member through the batched, cached lookup shared by
 * every `User` and `UserAvatar`. No id (`null`: cleared when their data was
 * erased), or one the workspace no longer knows, is a former member:
 * `former`, never looked up again. `error`: the lookup failed.
 */
export function useMember(
    api: WorkspacesApi,
    workspaceId: string,
    id: null | string | undefined,
) {
    const [member, setMember] =
        React.useState<WorkspacesWorkspaceMemberOutput | null>(() =>
            id ? getCachedMember(workspaceId, id) : null,
        );
    const [error, setError] = React.useState(false);
    const [former, setFormer] = React.useState(
        () => !id || isFormerMember(workspaceId, id),
    );
    const { getLogger } = useLogger();
    const round = useMembersRound(workspaceId, id ?? '');
    // Grows when this bot must be read again.
    const [botRound, setBotRound] = React.useState(0);
    // Changed elsewhere: the cache has it.
    useMemberUpdates((workspace, update) => {
        if (workspace !== workspaceId || update.user !== id) return;
        const cached = getCachedMember(workspaceId, id);
        if (cached) setMember(cached);
        if (update.bot) setBotRound((r) => r + 1);
    });
    // Erased meanwhile: a former member from now on.
    useMemberErased((workspace, user) => {
        if (workspace !== workspaceId || user !== id) return;
        setMember(null);
        setFormer(true);
    });

    React.useEffect(() => {
        if (!id || isFormerMember(workspaceId, id)) {
            setMember(null);
            setError(false);
            setFormer(true);
            return;
        }
        setFormer(false);
        const cached = getCachedMember(workspaceId, id);
        setMember(cached);
        setError(false);
        if (!needsLookup(workspaceId, id)) return;
        const cancel = queueMember(
            api,
            workspaceId,
            id,
            (resolved, isFormer) => {
                if (resolved) {
                    setMember(resolved);
                } else if (isFormer) {
                    setFormer(true);
                } else if (!cached) {
                    setError(true);
                }
            },
            getLogger('@busypeople/ui/hooks/members:flushPending'),
        );
        return cancel;
    }, [
        api,
        id,
        workspaceId,
        getLogger,
        /* effect dep */ round,
        /* effect dep */ botRound,
    ]);

    const shown = useShownMember();
    return { error, former, member: member && shown(member) };
}

/**
 * The name used for a member's avatar initials: their full name when known
 * (so "Ada Lovelace" gives "AL"), else their nickname, else their email,
 * else a bot's handle.
 */
export function memberAvatarName(m: WorkspacesWorkspaceMemberOutput): string {
    const full = [m.first_name, m.last_name].filter(Boolean).join(' ').trim();
    return full || m.nickname || m.email || m.bot?.handle || '';
}

/**
 * Loads several workspace members at once through the same batched,
 * cached lookup: by id, the member, `null` when it can't be resolved (a
 * former member, or the lookup failed), or `undefined` while loading.
 */
export function useMembers(
    api: WorkspacesApi,
    workspaceId: string | undefined,
    ids: string[],
): Readonly<
    Record<string, WorkspacesWorkspaceMemberOutput | null | undefined>
> {
    const key = [...new Set(ids)].sort().join(',');
    const { getLogger } = useLogger();
    // Resolved since the last cache read: bumps a render.
    const [failed, setFailed] = React.useState<ReadonlySet<string>>(
        () => new Set(),
    );
    const [, setVersion] = React.useState(0);
    const round = useMembersRound(workspaceId, key);
    // Grows when a bot of them must be read again.
    const [botRound, setBotRound] = React.useState(0);
    // Changed elsewhere: read the cache again.
    useMemberUpdates((workspace, update) => {
        if (workspace === workspaceId && key.split(',').includes(update.user)) {
            setVersion((v) => v + 1);
            if (update.bot) setBotRound((r) => r + 1);
        }
    });
    // Erased meanwhile: a former member, out of the cache.
    useMemberErased((workspace, user) => {
        if (workspace === workspaceId && key.split(',').includes(user)) {
            setVersion((v) => v + 1);
        }
    });

    React.useEffect(() => {
        if (!workspaceId || !key) return;
        const cancels = key
            .split(',')
            .filter(
                (id) =>
                    needsLookup(workspaceId, id) &&
                    !isFormerMember(workspaceId, id),
            )
            .map((id) =>
                queueMember(
                    api,
                    workspaceId,
                    id,
                    (resolved) => {
                        if (resolved) {
                            setVersion((v) => v + 1);
                        } else {
                            setFailed((f) => new Set(f).add(id));
                        }
                    },
                    getLogger('@busypeople/ui/hooks/members:flushPending'),
                ),
            );
        return () => {
            for (const cancel of cancels) cancel();
        };
    }, [
        api,
        getLogger,
        key,
        workspaceId,
        /* effect dep */ round,
        /* effect dep */ botRound,
    ]);

    const shown = useShownMember();
    if (!workspaceId || !key) return {};
    return Object.fromEntries(
        key.split(',').map((id) => [
            id,
            (() => {
                const cached = getCachedMember(workspaceId, id);
                return cached && shown(cached);
            })() ??
                (failed.has(id) || isFormerMember(workspaceId, id)
                    ? null
                    : undefined),
        ]),
    );
}
