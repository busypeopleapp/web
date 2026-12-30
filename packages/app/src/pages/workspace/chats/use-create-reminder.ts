import { useCallback } from 'react';

import { usePostReminder } from '@busypeople/app/pages/workspace/reminders/use-post-reminder';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    getServiceErrorCode,
    isBadRequestError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import { splitReminderText } from '@busypeople/lib/reminders/text';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';

import { DateTime } from 'luxon';
import { toast } from 'sonner';

/** A reminder to set in a chat: when, and what (or which message). */
export interface IChatReminder {
    date: string;
    /** Another member to remind, and their name. */
    for?: { id: string; name: string };
    /** The message it's about. */
    message?: string;
    /** What to remind of, however long: cut into a title when it must be. */
    note?: string;
    /**
     * Said from now ("in 20 minutes"): a moment, kept in the user's zone
     * for another member too.
     */
    relative?: boolean;
    /** `HH:MM`; none: 9:00 (the server's). */
    time: null | string;
}

/** When a reminder fires, said in a sentence ("Tuesday 1 December 14:00"). */
export function useReminderWhen() {
    const { locale } = useI18N();
    const zone = useTimeZone();
    return useCallback(
        (date: string, time: null | string) =>
            DateTime.fromISO(`${date}T${time ?? '09:00'}`, { zone })
                .setLocale(locale?.luxonCode ?? 'en-US')
                .toLocaleString({
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    month: 'long',
                    weekday: 'long',
                }),
        [locale, zone],
    );
}

/**
 * Sets reminders in a chat, for the user or another member: in the user's
 * time zone, or the other member's own for a time of day (the server's,
 * the zone left out). A text too long for a title goes whole in the
 * description. None of a private chat's text goes with them (the
 * server refuses it). Says when it's set, or why not; resolves with
 * whether it was.
 */
export function useCreateReminder(chat: string, privateChat: boolean) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const zone = useTimeZone();
    const when = useReminderWhen();
    const post = usePostReminder();

    return useCallback(
        async (reminder: IChatReminder): Promise<boolean> => {
            const { description, note } = splitReminderText(
                privateChat ? '' : (reminder.note ?? ''),
            );
            const other = reminder.for;
            try {
                await post({
                    chat,
                    date: reminder.date,
                    description,
                    ...(other ? { for: other.id } : {}),
                    ...(reminder.message ? { message: reminder.message } : {}),
                    ...(note ? { note } : {}),
                    ...(reminder.time ? { time: reminder.time } : {}),
                    // Another member's time of day: in their zone.
                    ...(other && !reminder.relative ? {} : { zone }),
                });
                toast.success(
                    other
                        ? __(
                              '%s will be reminded %s.',
                              other.name,
                              when(reminder.date, reminder.time),
                          )
                        : __(
                              'Reminder set for %s.',
                              when(reminder.date, reminder.time),
                          ),
                );
                return true;
            } catch (err) {
                getLogger(
                    '@busypeople/app/pages/workspace/chats/reminders',
                ).debug('failed to set a reminder', describeError(err));
                const fields = getServiceError(err)?.fields ?? {};
                toast.error(
                    getServiceErrorCode(err) === 'PlanQuota'
                        ? other
                            ? __(
                                  'You have too many reminders waiting for others: cancel some in My reminders.',
                              )
                            : __(
                                  'You have too many reminders waiting: mark some as done in My reminders.',
                              )
                        : isNotFoundError(err)
                          ? __('This chat or message can no longer be read.')
                          : isBadRequestError(err) && other && 'for' in fields
                            ? __(
                                  '%s can’t be reminded here: not an active member, or not in this chat.',
                                  other.name,
                              )
                            : isBadRequestError(err) && 'note' in fields
                              ? __(
                                    'Reminders in private chats don’t include text.',
                                )
                              : __('The reminder could not be set.'),
                );
                return false;
            }
        },
        [__, chat, getLogger, post, privateChat, when, zone],
    );
}
