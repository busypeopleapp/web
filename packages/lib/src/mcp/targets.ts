/** What an AI app's call acted on, as the server describes it. */
export interface IMCPCallTarget {
    id: string;
    label: string;
    type: string;
}

/**
 * The app's page for what a call acted on, when it has one that the
 * target's id alone can reach: a project or a project group (their id
 * redirects to their slug), a document, a calendar, a channel, the notifications. A task, an event or a
 * message needs its parent (project, calendar, chat), which the server
 * doesn't give yet: none.
 */
export function mcpTargetPath(target: IMCPCallTarget | null): null | string {
    if (!target) return null;
    const id = encodeURIComponent(target.id);
    switch (target.type) {
        case 'calendar':
            return `/calendar/${id}`;
        case 'channel':
            return `/chats/${id}`;
        case 'document':
            return `/docs/${id}`;
        case 'notification':
            return '/notifications';
        case 'project':
            return `/projects/${id}`;
        case 'project_group':
            return `/project-groups/${id}`;
        default:
            return null;
    }
}
