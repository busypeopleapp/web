import type { GuestAnswer } from '@busypeople/lib/guests/client';

/** Where the pages for people outside the workspace are. */
const GUEST_PATH = '/guest';

/** Whether a path is one of the guests' pages. */
export function isGuestPath(pathname: string): boolean {
    return pathname === GUEST_PATH || pathname.startsWith(`${GUEST_PATH}/`);
}

/** The answers of a mail's links (`a`). */
const LINK_ANSWERS: Record<string, GuestAnswer> = {
    maybe: 'tentative',
    no: 'declined',
    yes: 'accepted',
};

/** What a guest's link carries, in its fragment. */
export interface IGuestLink {
    /** The answer picked in the mail, to confirm; null: none. */
    answer: GuestAnswer | null;
    /** Lets its holder in: never logged, nor put in a URL. */
    token: null | string;
}

/**
 * Reads a guest link's fragment (`#t=<token>&a=yes`): a fragment never
 * leaves the browser by itself, so the token is in no log nor `Referer`.
 */
export function parseGuestLink(hash: string): IGuestLink {
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const answer = params.get('a') ?? '';
    return {
        answer: Object.hasOwn(LINK_ANSWERS, answer)
            ? LINK_ANSWERS[answer]
            : null,
        token: params.get('t')?.trim() || null,
    };
}
