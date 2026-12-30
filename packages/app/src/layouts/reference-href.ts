import { eventPath } from '@busypeople/app/pages/workspace/calendar/paths';
import {
    documentPath,
    folderPath,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import {
    projectPath,
    taskShortPath,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import type {
    IResolvedByKind,
    ReferenceHref,
} from '@busypeople/ui/hooks/references/context';

/** Where the chip of an item a document refers to leads. */
export const referenceHref: ReferenceHref = (kind, id, value) => {
    switch (kind) {
        case 'document': {
            // Descriptions are shown in their task or milestone, comments
            // in the thread of their page or task (`open` finds the task's
            // number); an older server doesn't say which.
            const { comment, profile } = value as IResolvedByKind['document'];
            if (profile === 'comment') {
                if (comment?.document) {
                    return `${documentPath(comment.document)}?thread=${encodeURIComponent(comment.thread)}`;
                }
                return comment?.task ? `${documentPath(id)}/open` : null;
            }
            return profile && profile !== 'page'
                ? `${documentPath(id)}/open`
                : documentPath(id);
        }
        case 'folder':
            return folderPath(id);
        case 'project': {
            const slug = (value as { slug?: string }).slug;
            return slug ? projectPath(slug) : null;
        }
        case 'task': {
            const number = (value as { number?: number }).number;
            return number ? taskShortPath(number) : null;
        }
        case 'message': {
            // A thread's reply opens in its thread.
            const { chat, thread_root: root } = value as {
                chat?: { id: string };
                thread_root?: null | string;
            };
            if (!chat) return null;
            // No message (a chat's reminder): the chat itself.
            if (!id) return `/chats/${chat.id}`;
            return root
                ? `/chats/${chat.id}?message=${root}&thread=${root}`
                : `/chats/${chat.id}?message=${id}`;
        }
        case 'event': {
            const calendar = (value as { calendar?: null | string }).calendar;
            return calendar ? eventPath(calendar, id) : null;
        }
        default:
            return null;
    }
};
