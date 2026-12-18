import type { IWorkspaceSetting } from '@busypeople/lib/chats/settings';

/** The workspace setting that lets members invite people to pages and calls. */
export const GUESTS_ENABLED_KEY = 'guests.enabled';

/** The workspace setting of how many days an invitation to a page works. */
const GUESTS_INVITATION_DAYS_KEY = 'guests.invitation_days';

/**
 * Whether people without an account can be given access:
 * - `on`: they can;
 * - `off`: the workspace's admins didn't turn it on;
 * - `instance`: turned off on the instance;
 * - `plan`: the workspace's plan leaves it out;
 * - `unknown`: not read yet, or a server without guest access.
 */
export type GuestAccess = 'instance' | 'off' | 'on' | 'plan' | 'unknown';

export interface IGuestSettings {
    access: GuestAccess;
    /** How many days a new invitation to a page works. */
    invitationDays: number;
}

/** Until read, as on the server by default. */
export const DEFAULT_GUEST_SETTINGS: Readonly<IGuestSettings> = {
    access: 'unknown',
    invitationDays: 7,
};

type Setting = IWorkspaceSetting & {
    available?: boolean;
    unavailable_reason?: null | string;
};

/** Reads guest access from a workspace's settings. */
export function parseGuestSettings(list: Setting[]): IGuestSettings {
    const days = Number.parseInt(
        list.find((s) => s.key === GUESTS_INVITATION_DAYS_KEY)?.value ?? '',
        10,
    );
    return {
        access: accessOf(list.find((s) => s.key === GUESTS_ENABLED_KEY)),
        invitationDays:
            days >= 1 ? days : DEFAULT_GUEST_SETTINGS.invitationDays,
    };
}

function accessOf(setting?: Setting): GuestAccess {
    if (!setting) return 'unknown';
    if (setting.available === false) {
        return setting.unavailable_reason === 'instance' ? 'instance' : 'plan';
    }
    return setting.value.trim() === 'true' ? 'on' : 'off';
}
