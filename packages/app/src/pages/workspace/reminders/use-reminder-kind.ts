import type { ComponentType } from 'react';

import type { DocumentsReminderOutput } from '@busypeople/server/client/api';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import { Bell, FileText, MessageSquare, SquareCheck } from 'lucide-react';

/**
 * What a reminder is about: an icon, and a sentence saying it, null for
 * one set alone, which its title says.
 */
export interface IReminderKind {
    icon: ComponentType<{ className?: string }>;
    kind: null | string;
}

/**
 * Says what a reminder is about, from what it came from: a chat's message
 * (`/remindme`), a to-do or a date in a page, or a reminder set alone.
 * `forOther`: one the user set for someone else, said without "you".
 */
export function useReminderKind(): (
    reminder: DocumentsReminderOutput,
    forOther?: boolean,
) => IReminderKind {
    const { __ } = useI18N();
    return (r, forOther = false) => {
        // None for a comment or a description: its title says what it is.
        const page = r.document_name;
        switch (r.source) {
            case 'chat':
                return {
                    icon: MessageSquare,
                    kind: forOther
                        ? r.chat_name
                            ? __('A message in %s', r.chat_name)
                            : __('A message in a direct chat')
                        : r.chat_name
                          ? __(
                                'A message in %s you wanted to come back to',
                                r.chat_name,
                            )
                          : __('A message you wanted to come back to'),
                };
            case 'todo':
                return {
                    icon: SquareCheck,
                    kind: !page
                        ? __('A to-do waiting for you')
                        : forOther
                          ? __('A to-do in %s', page)
                          : __('A to-do waiting for you in %s', page),
                };
            case 'note':
                return { icon: Bell, kind: null };
            default:
                return {
                    icon: FileText,
                    kind: !page
                        ? __('A date you asked to be reminded of')
                        : forOther
                          ? __('A date in %s', page)
                          : __(
                                'A date in %s you asked to be reminded of',
                                page,
                            ),
                };
        }
    };
}
