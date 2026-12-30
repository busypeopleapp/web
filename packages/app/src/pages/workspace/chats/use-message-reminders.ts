import { useCallback, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRemindersVersion, {
    rereadReminders,
} from '@busypeople/ui/hooks/reminders/use-version';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

/** How many of the user's pending reminders are read (each state). */
const READ = 100;

/**
 * The user's pending reminders (overdue or upcoming) about messages of a
 * chat: by message, the reminder; and `remove`, to turn one off. Read again
 * when they change anywhere.
 */
export function useMessageReminders(chat: string) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const version = useRemindersVersion();
    const [round, setRound] = useState(0);
    const workspaceId = workspace?.id ?? '';
    const { data } = useAPIQuery(
        async () => {
            if (!workspaceId) return { data: new Map<string, string>() };
            const [overdue, upcoming] = await Promise.all(
                (['overdue', 'upcoming'] as const).map((state) =>
                    api.documentsRemindersGet(
                        workspaceId,
                        `items=0-${READ - 1}`,
                        state,
                    ),
                ),
            );
            const byMessage = new Map<string, string>();
            for (const r of [...overdue.data.list, ...upcoming.data.list]) {
                if (r.chat === chat && r.message)
                    byMessage.set(r.message, r.id);
            }
            return { data: byMessage };
        },
        [
            api,
            chat,
            /* effect dep */ round,
            /* effect dep */ version,
            workspaceId,
        ],
        '@busypeople/app/pages/workspace/chats:message-reminders',
    );

    const remove = useCallback(
        async (message: string) => {
            const reminder = data?.get(message);
            if (!reminder || !workspaceId) return;
            try {
                // Turned off (its own): deleting is for one set for
                // someone else.
                await api.documentsRemindersReminderIdPatch(
                    workspaceId,
                    reminder,
                    { disabled: true },
                );
                toast.success(__('Reminder removed.'));
            } catch (err) {
                getLogger('@busypeople/app/pages/workspace/chats').debug(
                    'failed to remove a reminder',
                    describeError(err),
                );
                const gone = isNotFoundError(err);
                toast.error(
                    gone
                        ? __('This reminder is no longer available.')
                        : __('The reminder could not be removed.'),
                );
                if (gone) rereadReminders();
            }
            setRound((r) => r + 1);
        },
        [__, api, data, getLogger, workspaceId],
    );

    return { byMessage: data ?? new Map<string, string>(), remove };
}
