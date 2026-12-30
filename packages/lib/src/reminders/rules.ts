import type { DocumentsReminderOutput as Reminder } from '@busypeople/server/client/api';

/** Where a reminder stands. */
export type ReminderState = 'done' | 'off' | 'sent' | 'waiting';

/** What the user may do with a reminder. */
export interface IReminderPermissions {
    /** Ask for no notification, before it's sent (not a to-do's). */
    disable: boolean;
    /** Mark it done. */
    done: boolean;
    /** Change its text and date. */
    edit: boolean;
    /** Ask for its notification again, while it's still to come. */
    enable: boolean;
}

/**
 * Whether the server that gave this reminder knows descriptions (null for
 * none): an older one leaves the field out. It has no page for a reminder
 * alone either, and would ignore a new title or date without a word.
 */
export function hasReminderDetails(
    reminder: Partial<Pick<Reminder, 'description'>>,
): boolean {
    return reminder.description !== undefined;
}

/** Where a reminder stands: done, turned off, sent, or waiting. */
export function reminderState(
    reminder: Pick<Reminder, 'disabled' | 'done' | 'sent'>,
): ReminderState {
    if (reminder.done) return 'done';
    if (reminder.disabled) return 'off';
    return reminder.sent ? 'sent' : 'waiting';
}

/**
 * What `me` may do with a reminder: only the one reminded marks it done or
 * turns it off, and only one they set for themselves, from a chat or
 * alone, can be edited, until it's sent. Nothing in a read-only workspace.
 */
export function reminderPermissions(
    reminder: Reminder,
    me: string | undefined,
    readOnly = false,
    now = Date.now(),
): IReminderPermissions {
    const mine = !readOnly && !!me && reminder.user === me;
    return {
        disable:
            mine &&
            reminder.source !== 'todo' &&
            reminderState(reminder) === 'waiting',
        done: mine && !reminder.done,
        edit:
            mine &&
            reminder.created_by === me &&
            (reminder.source === 'chat' || reminder.source === 'note') &&
            !reminder.sent &&
            hasReminderDetails(reminder),
        enable:
            mine &&
            !reminder.sent &&
            reminderState(reminder) === 'off' &&
            Date.parse(reminder.due_at) > now,
    };
}
