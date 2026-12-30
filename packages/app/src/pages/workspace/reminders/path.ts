import { documentPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import { reminderHash } from '@busypeople/lib/documents/blocks';
import type { DocumentsReminderOutput } from '@busypeople/server/client/api';

/**
 * What a reminder is about: its chat at its message, or its page at its
 * date. Without a name, it may be a description or a comment: opened where
 * it's shown.
 */
export function reminderPath(reminder: DocumentsReminderOutput): string {
    if (reminder.chat) {
        return reminder.message
            ? `/chats/${reminder.chat}?message=${reminder.message}`
            : `/chats/${reminder.chat}`;
    }
    if (!reminder.document) return '/reminders';
    const path = documentPath(reminder.document);
    return `${reminder.document_name ? path : `${path}/open`}${reminderHash(reminder)}`;
}
