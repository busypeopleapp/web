/**
 * The fewest characters a member search takes (`text` on the members
 * routes): below, the server refuses it (422).
 */
const MEMBER_SEARCH_MIN = 3;

/** What to search members for: the text trimmed, or none while too short. */
export function memberSearchText(text: string): string | undefined {
    const trimmed = text.trim();
    return trimmed.length >= MEMBER_SEARCH_MIN ? trimmed : undefined;
}
