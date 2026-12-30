import useI18N from '@busypeople/ui/hooks/i18n/use';
import type {
    IResolvedByKind,
    ReferenceHref,
} from '@busypeople/ui/hooks/references/context';
import useReference from '@busypeople/ui/hooks/references/use';

type Document = IResolvedByKind['document'];

/** What a document is, to say it in a sentence. */
export interface IDocumentPlace {
    /** What the server says of it; undefined until known. */
    document: Document | undefined;
    /**
     * What it is; null when not known (yet), gone, or not for the user to
     * see.
     */
    kind:
        | 'comment'
        | 'milestone_description'
        | 'page'
        | 'task_description'
        | null;
    /**
     * A page's name, or the page or task a comment is on; null when it has
     * none, or it can't be read.
     */
    name: null | string;
    /** What a comment is on; null when the server doesn't say. */
    on: 'page' | 'task' | null;
    /** Something is still being read. */
    pending: boolean;
}

/**
 * Where a document leads: `hash` (its block, a date in it) is added, but
 * for a comment, opened in its page or task, which don't hold that block.
 */
export function documentTarget(
    href: ReferenceHref,
    id: string,
    document: Document | undefined,
    hash = '',
): null | string {
    if (!document || document.deleted || document.restricted) return null;
    const target = href('document', id, document);
    return target && document.profile !== 'comment'
        ? `${target}${hash}`
        : target;
}

/**
 * What a document is and its name: descriptions have none of their own, and
 * a comment goes by the page or the task it is on, resolved too.
 */
export function useDocumentPlace(id: string): IDocumentPlace {
    const { __ } = useI18N();
    const document = useReference('document', id);
    const comment =
        document?.profile === 'comment' ? document.comment : undefined;
    const pageId = comment?.document ?? '';
    const taskId = comment?.task ?? '';
    const page = useReference('document', pageId);
    const task = useReference('task', taskId);
    const hidden = document?.deleted || document?.restricted;
    const profile = hidden ? undefined : document?.profile;
    return {
        document,
        kind:
            !document || hidden
                ? null
                : profile === 'comment' ||
                    profile === 'milestone_description' ||
                    profile === 'task_description'
                  ? profile
                  : 'page',
        name:
            (pageId
                ? page?.name
                : taskId
                  ? task?.number &&
                    __('#%1$d %2$s', task.number, task.name ?? '')
                  : document?.name) || null,
        on: pageId ? 'page' : taskId ? 'task' : null,
        pending:
            (!!id && !document) || (!!pageId && !page) || (!!taskId && !task),
    };
}

/** Says a document: its name, or what it is when it has none of its own. */
export function useDocumentLabel(): (place: IDocumentPlace) => string {
    const { __, __p } = useI18N();
    return ({ document, kind, name, on }) => {
        switch (kind) {
            case 'comment':
                if (!name) return __p('reminder', 'A comment');
                return on === 'task'
                    ? __p('reminder', 'A comment on %s', name)
                    : __p('reminder', 'A comment in %s', name);
            case 'milestone_description':
                return __p('reminder', 'A milestone description');
            case 'page':
                return name ?? __('Untitled');
            case 'task_description':
                return __p('reminder', 'A task description');
            default:
                return document ? __('Reminder') : '…';
        }
    };
}
