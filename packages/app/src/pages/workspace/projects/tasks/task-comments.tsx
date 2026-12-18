import { useEffect, useRef, useState } from 'react';

import {
    addReply,
    addThread,
    removeComment,
    replaceComment,
    type TaskThread,
    toggleReaction,
} from '@busypeople/app/pages/workspace/projects/tasks/comment-threads';
import { useTaskThreads } from '@busypeople/app/pages/workspace/projects/tasks/use-task-threads';
import { useArchivedRefresh } from '@busypeople/app/pages/workspace/projects/use-archived-refresh';
import { useProjectArchived } from '@busypeople/app/pages/workspace/projects/use-project-admin';
import type { CommentValues } from '@busypeople/lib/documents/comment-schema';
import { isInvalidRequestError } from '@busypeople/lib/error/service.error';
import type { ProjectsTaskThreadOutputStatusChange } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    CommentComposer,
    CommentItem,
} from '@busypeople/ui/components/comment';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useReactionFailure from '@busypeople/ui/hooks/reactions/use-failure';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Archive, X } from 'lucide-react';

type Threads = ReturnType<typeof useTaskThreads>;

interface IRights {
    /** Threads opened, replies written, reactions (members, admins). */
    canComment: boolean;
    /** Anyone's comment deleted (project and workspace admins). */
    canModerate: boolean;
}

interface ITarget {
    projectId: string;
    taskId: string;
    workspaceId: string;
}

/** The change a thread was opened on, as its first line says it. */
function useStatusChangeLabel() {
    const { __ } = useI18N();
    return (change: ProjectsTaskThreadOutputStatusChange): string => {
        switch (change.kind) {
            case 'complete':
                return __('On completing the task');
            // Done without being completed.
            case 'close':
                return __('On closing the task');
            case 'reopen':
                return __('On reopening the task');
            case 'archive':
                return __('On archiving the task');
            case 'unarchive':
                return __('On unarchiving the task');
            default:
                // No status: back to Todo.
                return __(
                    'On the change of status to %s',
                    change.name ?? __('Todo'),
                );
        }
    };
}

/**
 * One thread: the change it was opened on, its first comment, its replies,
 * and a reply written once asked for.
 */
function TaskThreadCard({
    canComment,
    canModerate,
    focused,
    projectId,
    taskId,
    thread,
    update,
    workspaceId,
}: IRights &
    ITarget & {
        /** Shown from a link (a notification, the history). */
        focused: boolean;
        thread: TaskThread;
        update: Threads['update'];
    }) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { user } = useAuth();
    const me = user?.id ?? '';
    const statusChangeLabel = useStatusChangeLabel();
    const reactionFailed = useReactionFailure();
    // Archived meanwhile: the project read again, shown read-only.
    const guard = useArchivedRefresh(workspaceId);
    // A read-only workspace: even one's own comments stay as they are.
    const { readOnly } = useWorkspaceState();
    const [replying, setReplying] = useState(false);
    const card = useRef<HTMLElement>(null);
    useEffect(() => {
        if (focused) card.current?.scrollIntoView({ block: 'center' });
    }, [focused]);

    const [first, ...replies] = thread.comments;
    const item = (comment: TaskThread['comments'][number]) => {
        const mine = !!me && comment.author === me;
        return (
            <CommentItem
                // Writing rights too: none in an archived project.
                canDelete={!readOnly && canComment && (mine || canModerate)}
                canEdit={!readOnly && canComment && mine}
                canReact={canComment}
                comment={comment}
                key={comment.id}
                me={me}
                onDelete={async () => {
                    await guard(
                        api.projectsIdTasksTaskIdCommentsCommentIdDelete(
                            workspaceId,
                            projectId,
                            taskId,
                            comment.id,
                        ),
                    );
                    update((list) =>
                        removeComment(
                            list,
                            comment.id,
                            new Date().toISOString(),
                        ),
                    );
                }}
                onEdit={async (content) => {
                    const res = await guard(
                        api.projectsIdTasksTaskIdCommentsCommentIdPatch(
                            workspaceId,
                            projectId,
                            taskId,
                            comment.id,
                            { content },
                        ),
                    );
                    update((list) => replaceComment(list, res.data));
                }}
                onReact={(emoji, on) => {
                    update((list) =>
                        toggleReaction(list, comment.id, emoji, me, on),
                    );
                    const args = [
                        workspaceId,
                        projectId,
                        taskId,
                        comment.id,
                        emoji,
                    ] as const;
                    guard(
                        on
                            ? api.projectsIdTasksTaskIdCommentsCommentIdReactionsEmojiPut(
                                  ...args,
                              )
                            : api.projectsIdTasksTaskIdCommentsCommentIdReactionsEmojiDelete(
                                  ...args,
                              ),
                    ).catch((err: unknown) => {
                        // Back as it was.
                        update((list) =>
                            toggleReaction(list, comment.id, emoji, me, !on),
                        );
                        reactionFailed(err);
                    });
                }}
            />
        );
    };

    return (
        <article
            aria-label={__('Comment thread')}
            className={cn(
                'border',
                'flex',
                'flex-col',
                'gap-3',
                'p-3',
                'rounded-lg',
                'scroll-mt-20',

                focused && 'border-amber-400',
                focused && 'ring-2',
                focused && 'ring-amber-400/30',
            )}
            data-slot="task-thread"
            data-thread={thread.id}
            id={`thread-${thread.id}`}
            ref={card}
        >
            {thread.status_change && (
                <p
                    className={cn('text-muted-foreground', 'text-xs')}
                    data-slot="task-thread-change"
                >
                    {statusChangeLabel(thread.status_change)}
                </p>
            )}
            <ul className={cn('flex', 'flex-col', 'gap-3')}>
                {first && item(first)}
            </ul>
            {replies.length > 0 && (
                <ul
                    aria-label={__('Replies')}
                    className={cn(
                        'border-l',
                        'flex',
                        'flex-col',
                        'gap-3',
                        'ml-3',
                        'pl-3',
                    )}
                >
                    {replies.map(item)}
                </ul>
            )}
            {canComment &&
                (replying ? (
                    <CommentComposer
                        autoFocus
                        placeholder={__('Reply…')}
                        submitLabel={__('Reply')}
                        onCancel={() => setReplying(false)}
                        onSubmit={async (values) => {
                            const res = await guard(
                                api.projectsIdTasksTaskIdThreadsThreadIdCommentsPost(
                                    workspaceId,
                                    projectId,
                                    taskId,
                                    thread.id,
                                    { content: values.content ?? {} },
                                ),
                            );
                            update((list) =>
                                addReply(list, thread.id, res.data),
                            );
                            setReplying(false);
                        }}
                    />
                ) : (
                    <Button
                        className={cn('self-start')}
                        size="sm"
                        variant="ghost"
                        onClick={() => setReplying(true)}
                    >
                        {__('Reply')}
                    </Button>
                ))}
        </article>
    );
}

interface ITaskCommentsProps extends IRights, ITarget {
    /**
     * The activity of the user's state change just made here, offered to
     * be commented on; null: none.
     */
    change: null | string;
    /** The thread shown from a link, if any. */
    focus?: null | string;
    /** The change was commented on, or the offer given up. */
    onChangeDone: () => void;
}

/**
 * A task's comments: its threads, oldest first, then a new comment. After
 * the user changes the task's state here, the new comment goes with that
 * change, unless they give it up.
 */
export function TaskComments({
    canComment,
    canModerate,
    change,
    focus = null,
    onChangeDone,
    projectId,
    taskId,
    workspaceId,
}: ITaskCommentsProps) {
    const { __, __p } = useI18N();
    const { projects: api } = useAPI();
    const { readOnly } = useWorkspaceState();
    const archived = useProjectArchived(projectId);
    const guard = useArchivedRefresh(workspaceId);
    const { error, loading, threads, update } = useTaskThreads({
        projectId,
        taskId,
        workspaceId,
    });

    const open = async (values: CommentValues) => {
        try {
            const res = await guard(
                api.projectsIdTasksTaskIdThreadsPost(
                    workspaceId,
                    projectId,
                    taskId,
                    change
                        ? { activity: change, content: values.content ?? {} }
                        : { content: values.content ?? {} },
                ),
            );
            update((list) => addThread(list, res.data));
            if (change) onChangeDone();
        } catch (err) {
            // The change can no longer be commented on (it has a thread,
            // or is gone): the next try opens a thread of its own.
            if (change && isInvalidRequestError(err)) onChangeDone();
            throw err;
        }
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-4')}
            data-slot="task-comments"
        >
            {loading ? (
                <Skeleton className={cn('h-24', 'w-full')} />
            ) : error ? (
                <p className={cn('text-destructive', 'text-sm')}>
                    {__('The comments could not be loaded.')}
                </p>
            ) : threads.length === 0 ? (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__('No comment yet.')}
                </p>
            ) : (
                threads.map((thread) => (
                    <TaskThreadCard
                        canComment={canComment}
                        canModerate={canModerate}
                        focused={thread.id === focus}
                        key={thread.id}
                        projectId={projectId}
                        taskId={taskId}
                        thread={thread}
                        update={update}
                        workspaceId={workspaceId}
                    />
                ))
            )}
            {canComment && (
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    {change && (
                        <p
                            className={cn(
                                'flex',
                                'gap-2',
                                'items-center',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                            data-slot="task-comments-change"
                        >
                            <span className={cn('flex-1')}>
                                {__(
                                    'Your comment goes with the change you just made.',
                                )}
                            </span>
                            <Button
                                aria-label={__('Comment without the change')}
                                className={cn('size-6')}
                                size="icon-xs"
                                title={__('Comment without the change')}
                                variant="ghost"
                                onClick={onChangeDone}
                            >
                                <X className={cn('size-3.5')} />
                            </Button>
                        </p>
                    )}
                    <CommentComposer
                        placeholder={
                            change ? __('Say why…') : __('Add a comment…')
                        }
                        submitLabel={__p('comment-action', 'Comment')}
                        onSubmit={open}
                    />
                </div>
            )}
            {/* No comment box in a read-only workspace or an archived
                project: why. */}
            {readOnly ? (
                <ReadOnlyNote />
            ) : (
                archived && (
                    <p
                        className={cn(
                            'flex',
                            'gap-2',
                            'items-center',
                            'justify-center',
                            'px-3',
                            'py-2',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                        data-slot="task-comments-archived"
                    >
                        <Archive
                            aria-hidden
                            className={cn('shrink-0', 'size-4')}
                        />
                        {__(
                            'This project is archived: its comments can be read, not written.',
                        )}
                    </p>
                )
            )}
        </div>
    );
}
