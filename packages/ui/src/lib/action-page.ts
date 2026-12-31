import { eventPeekHref } from '@busypeople/lib/calendars/event-peek';
import type { ActionTarget } from '@busypeople/lib/chats/actions';

/** The page of the app a button leads to, or a form at its end; null when it does something else. */
export function pageOfTarget(
    target: ActionTarget,
    page: { pathname: string; search: string },
    integration: string,
): null | string {
    switch (target.type) {
        case 'chat':
            return `/chats/${target.id}`;
        case 'event':
            return eventPeekHref(page, target.id, target.calendar);
        case 'integration':
            return `/workspace/integrations/${encodeURIComponent(integration)}`;
        case 'page':
            return `/docs/${target.id}/open`;
        case 'project':
            return `/projects/${target.id}`;
        case 'reminders':
            return '/reminders';
        case 'task':
            return `/tasks/${target.number}`;
        default:
            return null;
    }
}
