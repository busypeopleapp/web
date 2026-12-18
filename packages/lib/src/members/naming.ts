import type { IWorkspaceSetting } from '@busypeople/lib/chats/settings';

/**
 * Which names a workspace's members have (`workspace.civility`,
 * `workspace.nicknames`). Off, the field is hidden everywhere; its values
 * stay stored, and come back once it's on again.
 */
export interface IMemberNaming {
    /** Members have a civility (`title`). */
    civility: boolean;
    /** Members have a nickname. */
    nicknames: boolean;
}

/** On until read, as on the server by default. */
export const DEFAULT_MEMBER_NAMING: Readonly<IMemberNaming> = {
    civility: true,
    nicknames: true,
};

/** Reads them from a workspace's settings. */
export function parseMemberNaming(list: IWorkspaceSetting[]): IMemberNaming {
    const on = (key: string, fallback: boolean) => {
        const v = list.find((s) => s.key === `workspace.${key}`)?.value.trim();
        return v === undefined ? fallback : v === 'true';
    };
    return {
        civility: on('civility', DEFAULT_MEMBER_NAMING.civility),
        nicknames: on('nicknames', DEFAULT_MEMBER_NAMING.nicknames),
    };
}

/**
 * A member as the workspace shows them: without their civility or
 * nickname when it doesn't use them. The same member when it uses both.
 */
export function shownNames<
    T extends { nickname?: null | string; title?: null | string },
>(member: T, naming: IMemberNaming): T {
    if (naming.civility && naming.nicknames) return member;
    return {
        ...member,
        ...(!naming.civility && { title: undefined }),
        ...(!naming.nicknames && { nickname: undefined }),
    };
}

/**
 * The fields the server refused because the workspace doesn't use them
 * (its civility or nicknames turned off while a form was open).
 */
export function refusedNameFields(
    fields: Readonly<Record<string, readonly string[]>> | undefined,
): ('nickname' | 'title')[] {
    return (['title', 'nickname'] as const).filter((f) => !!fields?.[f]);
}

/** Lower case, without accents (jerome finds Jérôme), as the server. */
function fold(text: string): string {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Whether a member found by a search still matches it through what the
 * workspace shows: every word typed inside a name it uses, the email or
 * the position. The server also matches nicknames, which a workspace
 * without them shouldn't.
 */
export function matchesShownNames(
    member: {
        email?: null | string;
        first_name?: null | string;
        last_name?: null | string;
        middle_name?: null | string;
        nickname?: null | string;
        position?: null | string;
        title?: null | string;
    },
    query: string,
    naming: IMemberNaming,
): boolean {
    const fields = [
        member.first_name,
        member.middle_name,
        member.last_name,
        member.email,
        member.position,
        naming.civility ? member.title : null,
        naming.nicknames ? member.nickname : null,
    ]
        .filter((f): f is string => !!f)
        .map(fold);
    return fold(query)
        .split(/\s+/)
        .filter(Boolean)
        .every((word) => fields.some((f) => f.includes(word)));
}

/**
 * A request without the civility or nickname the workspace doesn't use:
 * sent, even empty or unchanged, the server refuses them (422).
 */
export function withoutUnusedNames<
    T extends { nickname?: null | string; title?: null | string },
>(input: T, naming: IMemberNaming): T {
    const out = { ...input };
    if (!naming.civility) delete out.title;
    if (!naming.nicknames) delete out.nickname;
    return out;
}
