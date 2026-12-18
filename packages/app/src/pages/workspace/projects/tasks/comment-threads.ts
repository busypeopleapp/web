import type {
    DocumentsCommentOutput,
    ProjectsTaskThreadOutput,
} from '@busypeople/server/client/api';

export type TaskThread = ProjectsTaskThreadOutput;
type Comment = DocumentsCommentOutput;

/** `threads` with `change` made to the comment `id`, wherever it is. */
function mapComment(
    threads: TaskThread[],
    id: string,
    change: (comment: Comment) => Comment,
): TaskThread[] {
    return threads.map((t) =>
        t.comments.some((c) => c.id === id)
            ? {
                  ...t,
                  comments: t.comments.map((c) =>
                      c.id === id ? change(c) : c,
                  ),
              }
            : t,
    );
}

/**
 * The user's reaction added or removed, before the server says so. Adding
 * it twice or removing one that isn't there changes nothing, as on the
 * server; an emoji left without anyone goes.
 */
export function toggleReaction(
    threads: TaskThread[],
    commentId: string,
    emoji: string,
    me: string,
    on: boolean,
): TaskThread[] {
    return mapComment(threads, commentId, (c) => {
        const reactions = c.reactions ?? [];
        const found = reactions.find((r) => r.emoji === emoji);
        if (on) {
            if (found?.users.includes(me)) return c;
            return {
                ...c,
                reactions: found
                    ? reactions.map((r) =>
                          r === found ? { ...r, users: [...r.users, me] } : r,
                      )
                    : [...reactions, { emoji, users: [me] }],
            };
        }
        if (!found?.users.includes(me)) return c;
        return {
            ...c,
            reactions: reactions
                .map((r) =>
                    r === found
                        ? { ...r, users: r.users.filter((u) => u !== me) }
                        : r,
                )
                .filter((r) => r.users.length > 0),
        };
    });
}

/** The comment as the server returned it after an edit. */
export function replaceComment(
    threads: TaskThread[],
    comment: Comment,
): TaskThread[] {
    return mapComment(threads, comment.id, () => comment);
}

/** A reply added at the end of its thread (once). */
export function addReply(
    threads: TaskThread[],
    threadId: string,
    comment: Comment,
): TaskThread[] {
    return threads.map((t) =>
        t.id === threadId && !t.comments.some((c) => c.id === comment.id)
            ? { ...t, comments: [...t.comments, comment] }
            : t,
    );
}

/** A new thread added last (once). */
export function addThread(
    threads: TaskThread[],
    thread: TaskThread,
): TaskThread[] {
    return threads.some((t) => t.id === thread.id)
        ? threads
        : [...threads, thread];
}

/**
 * A comment deleted, as the list shows it: a reply goes; a first comment
 * stays as a placeholder while replies remain; a thread left without a
 * comment shown goes.
 */
export function removeComment(
    threads: TaskThread[],
    commentId: string,
    deletedAt: string,
): TaskThread[] {
    return threads.flatMap((t) => {
        const index = t.comments.findIndex((c) => c.id === commentId);
        if (index === -1) return [t];
        const comments =
            index === 0
                ? t.comments.map((c, i) =>
                      i === 0
                          ? {
                                ...c,
                                content: null as unknown as Comment['content'],
                                deleted_at: deletedAt,
                                reactions: [],
                            }
                          : c,
                  )
                : t.comments.filter((c) => c.id !== commentId);
        return comments.some((c) => !c.deleted_at) ? [{ ...t, comments }] : [];
    });
}
