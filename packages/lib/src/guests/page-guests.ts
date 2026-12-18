/** The people invited to a page by email, for those who manage it. */
import type { GuestsrestInvitationOutput } from '@busypeople/server/client/api';

import axios from 'axios';

/** The most people invited at once (the server's limit). */
export const MAX_PAGE_INVITES = 20;

/**
 * Someone from outside the workspace, invited to a page. Its `state` is
 * `pending` until they first come in, and `revoked` by someone, or when who
 * invited them left the workspace or no longer manages the page.
 */
export type IPageGuest = GuestsrestInvitationOutput;

/** Whether an invitation still opens the page. */
export function isPageGuestActive({
    state,
}: Pick<IPageGuest, 'state'>): boolean {
    return state === 'accepted' || state === 'pending';
}

/** The refusals with an error type of their own, not about what was typed. */
const REFUSALS = [
    /** Guest access was turned off. */
    'GuestAccessDisabled',
    /** Too many invitations today: the member's, or the workspace's. */
    'GuestLimitMember',
    'GuestLimitWorkspace',
    /** The instance sends no email. */
    'NoMailing',
] as const;

interface IPageGuestRefusal {
    /** Why, in the user's language: to show as it is. */
    message: string;
    type: (typeof REFUSALS)[number];
}

/**
 * Reads why people could not be invited; null when it's about what was
 * typed, and for any other error.
 */
export function pageGuestRefusal(error: unknown): IPageGuestRefusal | null {
    if (!axios.isAxiosError(error)) return null;
    const body = error.response?.data as null | Partial<IPageGuestRefusal>;
    const type = REFUSALS.find((t) => t === body?.type);
    return type && body?.message ? { message: body.message, type } : null;
}
