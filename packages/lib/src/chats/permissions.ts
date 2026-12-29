/** What the permissions need to know of a chat. */
export interface IPermissionChat {
    /**
     * The workspace's default channel: everyone's in it, for good (no
     * leaving, removing, banning, archiving, deleting, nor visibility).
     */
    is_default?: boolean | null;
    kind: 'channel' | 'direct' | 'group' | 'topic';
    members_can_invite: boolean;
    /** How many members it has (the default channel's `@channel` rule). */
    members_count?: number;
    /** The caller's membership; absent when not a member. */
    membership?: null | { pending?: boolean; role: 'admin' | 'member' };
    /** Set for private chats (end-to-end encrypted). */
    mls_epoch?: null | number;
    state: 'archived' | 'closed' | 'open';
    visibility: 'closed' | 'private' | 'public';
}

/** What the caller may do in a chat, to show or hide actions. */
export interface IChatPermissions {
    /** Archive or unarchive it. */
    archive: boolean;
    /** Ban people from it. */
    ban: boolean;
    /** Delete it for everyone. */
    delete: boolean;
    /**
     * Mention everyone with `@channel` and `@here`: not in direct chats, and
     * in a default channel over `DEFAULT_CHANNEL_BROADCAST_MAX` members,
     * workspace admins only (others' notify nobody).
     */
    everyone: boolean;
    /** Hide it from the user's list (until it moves again). */
    hide: boolean;
    /** Add members (within the group size limit for groups). */
    invite: boolean;
    /** Join it without an invitation. */
    join: boolean;
    /** Leave it. */
    leave: boolean;
    /**
     * Read its messages without being a member: a public channel, open to
     * everyone in the workspace, read-only until joined.
     */
    preview: boolean;
    /** Read its messages: an active (not pending) member, or a preview. */
    read: boolean;
    /**
     * The caller's admin actions on it go to the workspace's admin log: a
     * workspace admin acting where they are not a chat admin.
     */
    recorded: boolean;
    /** Remove members. */
    remove: boolean;
    /** Rename it or change its description. */
    rename: boolean;
    /** Change members' roles (admin, member). */
    roles: boolean;
    /** Change its settings: visibility, "members can invite". */
    settings: boolean;
    /**
     * Post messages: an active member of an open chat, within working hours
     * when the workspace restricts chats outside them.
     */
    write: boolean;
}

/**
 * Above this many members, only workspace admins notify the default
 * channel with `@channel` and `@here`.
 */
const DEFAULT_CHANNEL_BROADCAST_MAX = 1000;

/**
 * What the caller may do in a chat (§2.3 of the chats contract). The
 * server decides; this only hides what it would refuse.
 */
export function chatPermissions(
    chat: IPermissionChat,
    me: {
        /** Chat writes are refused to the caller right now (working hours). */
        outsideWorkHours?: boolean;
        workspaceAdmin: boolean;
    },
): IChatPermissions {
    const member = !!chat.membership;
    const active = member && !chat.membership?.pending;
    const chatAdmin = chat.membership?.role === 'admin';
    const wsAdmin = me.workspaceAdmin;
    const isPrivate = chat.visibility === 'private';
    const open = chat.state === 'open';
    const archived = chat.state === 'archived';
    // Channel and topic admins, and workspace admins.
    const manager = wsAdmin || (chatAdmin && chat.kind !== 'group');

    const can = {
        archive: false,
        ban: false,
        delete: false,
        invite: false,
        join: false,
        leave: false,
        remove: false,
        rename: false,
        roles: false,
        settings: false,
    };

    switch (chat.kind) {
        case 'channel':
            can.archive = manager;
            can.ban = manager;
            can.delete = manager;
            can.invite =
                !archived &&
                (manager ||
                    (active &&
                        (chat.visibility === 'public' ||
                            chat.members_can_invite)));
            can.join =
                !member &&
                !archived &&
                (chat.visibility === 'public' || (wsAdmin && !isPrivate));
            can.leave = member;
            can.remove = manager;
            can.rename = manager && !archived;
            can.roles = manager;
            can.settings = manager && !archived;
            break;
        case 'group':
            // Not deleted from here: end-to-end encrypted, only archived.
            can.archive = wsAdmin;
            can.invite = active && open;
            can.join = !member && wsAdmin && !isPrivate;
            can.leave = member;
            can.remove = wsAdmin;
            can.rename = (active || wsAdmin) && !archived;
            break;
        case 'topic':
            // Its name and state follow the task, and its members are the
            // people involved in the task.
            can.leave = member;
            break;
        case 'direct':
            // Nothing to change: neither archived nor deleted.
            break;
    }

    // The default channel: everyone in it, for good. Renaming stays, and
    // so does adding: bots don't join it on their own.
    if (chat.is_default) {
        can.archive = false;
        can.ban = false;
        can.delete = false;
        can.leave = false;
        can.remove = false;
        can.settings = false;
    }

    const preview =
        !member && chat.kind === 'channel' && chat.visibility === 'public';

    return {
        ...can,
        everyone:
            chat.kind !== 'direct' &&
            (!chat.is_default ||
                wsAdmin ||
                (chat.members_count ?? 0) <= DEFAULT_CHANNEL_BROADCAST_MAX),
        hide: member && !chat.is_default,
        preview,
        read: active || preview,
        recorded: wsAdmin && !chatAdmin,
        write: active && open && !me.outsideWorkHours,
    };
}

/**
 * Why a chat is read-only, to say it next to the disabled composer:
 * - `archived`: archived by an admin;
 * - `topic`: its task is completed or archived;
 * - `bot`: a direct chat with a bot whose integration was removed;
 * - `direct`: the other person left the workspace;
 * - `private`: private chats are turned off in the workspace;
 * - `closed`: closed for another reason.
 *
 * `null` when the chat is open.
 */
export type ReadOnlyReason =
    'archived' | 'bot' | 'closed' | 'direct' | 'private' | 'topic';

/** Who a direct chat is between, to say why it closed. */
export interface IDirectPair {
    /**
     * The other member is an integration's bot. Whether it is known as
     * removed doesn't matter: nothing says it live, only the chat closes.
     */
    bot?: boolean;
    /** The reader is the one who left the workspace. */
    readerLeft?: boolean;
}

export function readOnlyReason(
    chat: IPermissionChat,
    { bot, readerLeft }: IDirectPair = {},
): null | ReadOnlyReason {
    if (chat.state === 'open') return null;
    if (chat.state === 'archived') return 'archived';
    // Direct chats are private too, but only close when one of the pair
    // left the workspace.
    if (chat.kind === 'direct') {
        if (bot) return readerLeft ? 'closed' : 'bot';
        return 'direct';
    }
    if (chat.visibility === 'private') return 'private';
    if (chat.kind === 'topic') return 'topic';
    return 'closed';
}
