/**
 * How a person is named everywhere: their full name is their civility,
 * first, middle and last names, in that order; shown by their nickname
 * when they have one, else that full name.
 */

/** A person's name fields (any of them may be missing). */
export interface IPersonNames {
    first_name?: null | string;
    last_name?: null | string;
    middle_name?: null | string;
    nickname?: null | string;
    title?: null | string;
}

/** Civility, first, middle and last names, those there; empty for none. */
export function fullName(person: IPersonNames): string {
    return [
        person.title,
        person.first_name,
        person.middle_name,
        person.last_name,
    ]
        .map((part) => part?.trim())
        .filter(Boolean)
        .join(' ');
}

/**
 * What a member does in a workspace ("Designer", "Head of sales"), shown
 * under their name; empty when not set. Like their names, it belongs to
 * the workspace.
 */
export function memberPosition(
    member: IPersonNames & { position?: null | string },
): string {
    return member.position?.trim() ?? '';
}

/** What a person is called: their nickname, else their full name. */
export function displayName(person: IPersonNames): string {
    return person.nickname?.trim() || fullName(person);
}
