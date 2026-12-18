import type { IWorkspaceSetting } from '@busypeople/lib/chats/settings';

/**
 * External calendar sync (`calendars.sync`: `.ics` feeds and CalDAV app
 * passwords):
 * - `available`: on (the plan includes it, or the workspace has no plan);
 * - `plan`: the workspace's plan leaves it out, an upgrade case;
 * - `disabled`: the workspace's admins turned it off.
 *
 * Off, feeds and app passwords are kept but paused: none is made, the
 * existing ones can still be revoked.
 */
export type CalendarSync = 'available' | 'disabled' | 'plan';

/** The calendar switches of a workspace. */
export interface ICalendarSettings {
    /** Calendars are on: off, every calendar route answers 403. */
    enabled: boolean;
    /** The default length of a "next free slot" search, in minutes. */
    freeSlotMinutes: number;
    /** External calendar sync, available until read. */
    sync: CalendarSync;
}

/** Off until read, as on the server by default. */
export const DEFAULT_CALENDAR_SETTINGS: Readonly<ICalendarSettings> = {
    enabled: false,
    freeSlotMinutes: 30,
    sync: 'available',
};

/** Reads the calendar settings from a workspace's settings. */
export function parseCalendarSettings(
    list: (IWorkspaceSetting & {
        available?: boolean;
        unavailable_reason?: null | string;
    })[],
): ICalendarSettings {
    const enabled = list
        .find((s) => s.key === 'calendars.enabled')
        ?.value.trim();
    const minutes = Number(
        list.find((s) => s.key === 'calendars.free_slot_minutes')?.value,
    );
    // No such setting (an older server): nothing gates sync.
    const sync = list.find((s) => s.key === 'calendars.sync');
    return {
        enabled: enabled === 'true',
        freeSlotMinutes:
            Number.isInteger(minutes) && minutes >= 5 && minutes <= 1440
                ? minutes
                : DEFAULT_CALENDAR_SETTINGS.freeSlotMinutes,
        sync:
            !sync || sync.value.trim() === 'true'
                ? 'available'
                : sync.available === false && sync.unavailable_reason === 'plan'
                  ? 'plan'
                  : 'disabled',
    };
}
