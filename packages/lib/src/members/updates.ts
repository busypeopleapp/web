/**
 * The `workspace.member.updated` realtime frame: a member's names or
 * position changed in a workspace (by an admin or by them). Its data holds
 * the values after the change; a name missing from it is empty.
 */
export interface IWorkspaceMemberUpdated {
    /**
     * An integration's bot: what its integration allows may have changed
     * too, which the frame doesn't say. The member is read again.
     */
    bot?: boolean;
    first_name?: string;
    last_name?: string;
    middle_name?: string;
    nickname?: string;
    /** Their picture after the change (a new id: new bytes), or none. */
    picture?: null | { color: string; id: string };
    position: null | string;
    title?: string;
    /** The member. */
    user: string;
}

/** The frame's type, apart from chats' and projects' `member.updated`. */
export const WORKSPACE_MEMBER_UPDATED = 'workspace.member.updated';

/**
 * The `workspace.member_erased` realtime frame: a member's data was erased
 * from the workspace (by them, or an instance admin). They are a former
 * member from now on; one frame per member.
 */
export const WORKSPACE_MEMBER_ERASED = 'workspace.member_erased';

/** The `workspace.member_erased` frame's data. */
export interface IWorkspaceMemberErased {
    /** The former member. */
    user: string;
}

/** What the frame changes in a member. */
export interface IUpdatableMember {
    first_name?: null | string;
    last_name?: null | string;
    middle_name?: null | string;
    nickname?: null | string;
    picture?: null | { color: string; id: string };
    position?: null | string;
    title?: null | string;
}

/** A member with the frame's names and position (the rest unchanged). */
export function applyMemberUpdate<T extends IUpdatableMember>(
    member: T,
    update: IWorkspaceMemberUpdated,
): T {
    return {
        ...member,
        first_name: update.first_name ?? '',
        last_name: update.last_name ?? '',
        middle_name: update.middle_name ?? '',
        nickname: update.nickname ?? '',
        picture: update.picture ?? null,
        position: update.position ?? null,
        title: update.title ?? '',
    };
}
