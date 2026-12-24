import { useEffect, useRef, useState } from 'react';

import type { Thread } from '@busypeople/app/pages/workspace/docs/use-threads';
import type { CommentValues } from '@busypeople/lib/documents/comment-schema';
import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import { Button } from '@busypeople/ui/components/button';
import {
    CommentComposer,
    CommentItem,
} from '@busypeople/ui/components/comment';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useReactionFailure from '@busypeople/ui/hooks/reactions/use-failure';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import type {
    ICommentAnchor,
    ICommentBlock,
    ICommentsView,
} from '@busypeople/ui/lib/rich-text-comments';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

/**
 * A thread: the text it's about (a click shows it in the page), its
 * comments, a reply, and resolving (or reopening) it.
 */
function ThreadCard({
    active,
    canComment,
    canManage,
    canResolve,
    documentId,
    onActivate,
    thread,
    view,
}: {
    active: boolean;
    /** Replies written (comments on in the workspace). */
    canComment: boolean;
    canManage: boolean;
    /** Resolved and reopened (comments off too). */
    canResolve: boolean;
    documentId: string;
    onActivate: () => void;
    thread: Thread;
    view: ICommentsView | null;
}) {
    const { __ } = useI18N();
    // A read-only workspace: even one's own comments stay as they are.
    const { readOnly } = useWorkspaceState();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { user } = useAuth();
    const workspaceId = workspace?.id ?? '';
    const card = useRef<HTMLElement>(null);
    const reactionFailed = useReactionFailure();
    const resolved = !!thread.resolved_at;
    // What the block is, said with its kind ("On a diagram: Flow").
    const blockLabel = (
        block: null | { title: null | string; type: string },
    ): string => {
        const kinds: Record<string, string> = {
            attachment: __('On a file'),
            blockquote: __('On a quote'),
            bulletList: __('On a list'),
            callout: __('On a callout'),
            codeBlock: __('On a code block'),
            columns: __('On columns'),
            details: __('On a toggle'),
            diagram: __('On a diagram'),
            eventCard: __('On a calendar event'),
            heading: __('On a heading'),
            horizontalRule: __('On a divider'),
            image: __('On an image'),
            mathBlock: __('On a formula'),
            messageQuote: __('On a chat message'),
            orderedList: __('On a list'),
            pageLink: __('On a page link'),
            paragraph: __('On a paragraph'),
            table: __('On a table'),
            tableOfContents: __('On a table of contents'),
            taskList: __('On a to-do list'),
            widget: __('On a widget'),
        };
        const kind = (block && kinds[block.type]) || __('On a block');
        return block?.title ? __('%s: %s', kind, block.title) : kind;
    };
    // Who resolved it, and when.
    const { workspaces: workspacesApi } = useAPI();
    const memberName = useMemberName();
    const resolver = useMembers(
        workspacesApi,
        workspaceId,
        resolved && thread.resolved_by ? [thread.resolved_by] : [],
    )[thread.resolved_by ?? ''];
    // Shown: in sight in the panel, which scrolls alone (moving the page
    // too would stop it scrolling to the thread's text).
    useEffect(() => {
        const el = card.current;
        if (!active || !el) return;
        let box = el.parentElement;
        while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) {
            box = box.parentElement;
        }
        if (!box) return;
        const at = el.getBoundingClientRect();
        const frame = box.getBoundingClientRect();
        if (at.top < frame.top) box.scrollTop -= frame.top - at.top;
        else if (at.bottom > frame.bottom) {
            box.scrollTop += at.bottom - frame.bottom;
        }
    }, [active]);

    const toggleResolved = async () => {
        try {
            if (resolved) {
                await api.documentsDocumentIdThreadsThreadIdReopenPost(
                    workspaceId,
                    documentId,
                    thread.id,
                );
            } else {
                await api.documentsDocumentIdThreadsThreadIdResolvePost(
                    workspaceId,
                    documentId,
                    thread.id,
                );
            }
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/docs/comments').debug(
                'failed to resolve a thread',
                describeError(err),
            );
            toast.error(__('The thread could not be changed.'));
        }
    };

    return (
        <article
            aria-label={thread.quote ?? __('Comment on the page')}
            className={cn(
                'bg-background',
                'border',
                'flex',
                'flex-col',
                'gap-3',
                'p-3',
                'rounded-lg',

                active && 'border-amber-400',
                active && 'ring-2',
                active && 'ring-amber-400/30',
                resolved && 'opacity-80',
            )}
            data-slot="docs-thread"
            data-thread={thread.id}
            ref={card}
            onClick={onActivate}
        >
            <div className={cn('flex', 'gap-2', 'items-start')}>
                {thread.anchor === 'page' && thread.quote ? (
                    // Its text was replaced (by an AI app): the quote kept,
                    // pointing nowhere in the page any more.
                    <div
                        className={cn(
                            'flex',
                            'flex-1',
                            'flex-col',
                            'gap-1',
                            'min-w-0',
                        )}
                        data-slot="docs-thread-replaced"
                    >
                        <blockquote
                            className={cn(
                                'border-amber-400',
                                'border-l-2',
                                'line-clamp-3',
                                'pl-2',
                                'text-muted-foreground',
                                'text-sm',
                            )}
                        >
                            {thread.quote}
                        </blockquote>
                        <span
                            className={cn(
                                'italic',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                        >
                            {__('Text since replaced')}
                        </span>
                    </div>
                ) : thread.quote ? (
                    <button
                        className={cn(
                            'border-amber-400',
                            'border-l-2',
                            'flex-1',
                            'line-clamp-3',
                            'min-w-0',
                            'pl-2',
                            'text-left',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                        title={__('Show it in the page')}
                        type="button"
                        onClick={() => {
                            onActivate();
                            view?.reveal({ thread: thread.id });
                        }}
                    >
                        {thread.quote}
                    </button>
                ) : thread.anchor === 'block' ? (
                    <button
                        className={cn(
                            'flex-1',
                            'hover:underline',
                            'text-left',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                        title={__('Show it in the page')}
                        type="button"
                        onClick={() => {
                            onActivate();
                            // Wherever the block is, under any id it had.
                            view?.reveal({ blockIds: thread.block_ids });
                        }}
                    >
                        {blockLabel(view?.block(thread.block_ids) ?? null)}
                    </button>
                ) : (
                    <span
                        className={cn(
                            'flex-1',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {__('On the page')}
                    </span>
                )}
                {canResolve && (
                    <Button
                        aria-label={
                            resolved
                                ? __('Reopen the thread')
                                : __('Resolve the thread')
                        }
                        className={cn('size-7', 'shrink-0')}
                        size="icon-sm"
                        title={
                            resolved
                                ? __('Reopen the thread')
                                : __('Resolve the thread')
                        }
                        variant="ghost"
                        onClick={(e) => {
                            e.stopPropagation();
                            void toggleResolved();
                        }}
                    >
                        {resolved ? <RotateCcw /> : <Check />}
                    </Button>
                )}
            </div>
            <ul className={cn('flex', 'flex-col', 'gap-3')}>
                {thread.comments.map((comment) => {
                    const mine = !!user?.id && comment.author === user.id;
                    return (
                        <CommentItem
                            canDelete={!readOnly && (mine || canManage)}
                            canEdit={!readOnly && mine}
                            canReact={canComment}
                            comment={comment}
                            key={comment.id}
                            me={user?.id ?? ''}
                            onDelete={async () => {
                                await api.documentsDocumentIdCommentsCommentIdDelete(
                                    workspaceId,
                                    documentId,
                                    comment.id,
                                );
                            }}
                            onEdit={async (content) => {
                                await api.documentsDocumentIdCommentsCommentIdPatch(
                                    workspaceId,
                                    documentId,
                                    comment.id,
                                    { content },
                                );
                            }}
                            // The page's threads are read again on the
                            // change (`comments.changed`).
                            onReact={(emoji, on) => {
                                const args = [
                                    workspaceId,
                                    documentId,
                                    comment.id,
                                    emoji,
                                ] as const;
                                (on
                                    ? api.documentsDocumentIdCommentsCommentIdReactionsEmojiPut(
                                          ...args,
                                      )
                                    : api.documentsDocumentIdCommentsCommentIdReactionsEmojiDelete(
                                          ...args,
                                      )
                                ).catch(reactionFailed);
                            }}
                        />
                    );
                })}
            </ul>
            {thread.resolved_at && (
                <p
                    className={cn('text-muted-foreground', 'text-xs')}
                    data-slot="docs-thread-resolved"
                >
                    <RelativeTime
                        at={thread.resolved_at}
                        sentence={(ago) =>
                            __(
                                'Resolved by %s, %s',
                                // No one: a former member.
                                thread.resolved_by
                                    ? memberName(resolver)
                                    : __('Former member'),
                                ago,
                            )
                        }
                    />
                </p>
            )}
            {canComment && !resolved && active && (
                <CommentComposer
                    placeholder={__('Reply…')}
                    submitLabel={__('Reply')}
                    onSubmit={async (values) => {
                        await api.documentsDocumentIdThreadsThreadIdCommentsPost(
                            workspaceId,
                            documentId,
                            thread.id,
                            { content: values.content ?? {} },
                        );
                    }}
                />
            )}
        </article>
    );
}

/**
 * A page's comment threads: open ones, resolved ones (folded), and those
 * whose text was deleted (orphaned, still resolvable). A comment on
 * selected text (from the editor) or on the whole page is written here.
 */
export function CommentsPanel({
    active,
    canComment,
    canManage,
    canResolve,
    documentId,
    draft,
    error,
    loading,
    onActive,
    onDraftDone,
    threads,
    view,
}: {
    /** The thread shown (from its text, a link…). */
    active: null | string;
    /** New threads and replies (comments on in the workspace). */
    canComment: boolean;
    canManage: boolean;
    /** Threads resolved and reopened (comments off too). */
    canResolve: boolean;
    documentId: string;
    /** Selected text, or a whole block, a thread is being opened on. */
    draft: ICommentAnchor | ICommentBlock | null;
    error: unknown;
    loading: boolean;
    onActive: (thread: null | string) => void;
    /** The new thread was opened (its id), or given up (null). */
    onDraftDone: (thread: null | string) => void;
    threads: Thread[];
    /** The editor's ways to show threads (null until it's there). */
    view: ICommentsView | null;
}) {
    const { __, __p } = useI18N();
    const { documents: settings } = useWorkspaceSettings();
    const commentsOn = settings.comments;
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const [pageComment, setPageComment] = useState(false);
    const [showResolved, setShowResolved] = useState(false);

    const open = threads.filter((t) => !t.resolved_at && !t.orphaned);
    const resolved = threads.filter((t) => t.resolved_at && !t.orphaned);
    const orphaned = threads.filter((t) => t.orphaned);

    const openThread = async (
        values: CommentValues,
        anchor: ICommentAnchor | ICommentBlock | null,
    ) => {
        const onText = anchor && 'apply' in anchor ? anchor : null;
        const onBlock = anchor && !('apply' in anchor) ? anchor : null;
        let thread: string;
        try {
            const res = await api.documentsDocumentIdThreadsPost(
                workspaceId,
                documentId,
                onBlock
                    ? { block: onBlock.id, content: values.content ?? {} }
                    : {
                          block: onText?.block ?? null,
                          content: values.content ?? {},
                          quote: onText?.quote ?? null,
                      },
            );
            thread = res.data.id;
        } catch (err) {
            if (onBlock && isNotFoundError(err)) {
                // The block went (someone deleted it meanwhile).
                toast.error(__('This block is no longer on the page.'));
                onDraftDone(null);
                return;
            }
            throw err;
        }
        // Its text marked: the page holds the thread.
        onText?.apply(thread);
        onDraftDone(thread);
        setPageComment(false);
    };

    const card = (thread: Thread) => (
        <ThreadCard
            active={thread.id === active}
            canComment={canComment}
            canManage={canManage}
            canResolve={canResolve}
            documentId={documentId}
            key={thread.id}
            thread={thread}
            view={view}
            onActivate={() => onActive(thread.id)}
        />
    );

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-4')}
            data-slot="docs-comments"
        >
            {draft && (
                <section
                    aria-label={__('New comment')}
                    className={cn(
                        'border',
                        'border-amber-400',
                        'flex',
                        'flex-col',
                        'gap-2',
                        'p-3',
                        'rounded-lg',
                    )}
                >
                    <p
                        className={cn(
                            'border-amber-400',
                            'border-l-2',
                            'line-clamp-3',
                            'pl-2',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {'apply' in draft ? draft.quote : draft.label}
                    </p>
                    <CommentComposer
                        autoFocus
                        key={'apply' in draft ? draft.quote : draft.id}
                        placeholder={__('Add a comment…')}
                        submitLabel={__p('comment-action', 'Comment')}
                        onCancel={() => {
                            if ('apply' in draft) draft.cancel();
                            onDraftDone(null);
                        }}
                        onSubmit={(values) => openThread(values, draft)}
                    />
                </section>
            )}
            {!commentsOn && (
                <p
                    className={cn('text-muted-foreground', 'text-xs')}
                    data-slot="docs-comments-off"
                >
                    {__(
                        'Comments are turned off in this workspace: those here can still be read and resolved.',
                    )}
                </p>
            )}
            {canComment &&
                !draft &&
                (pageComment ? (
                    <CommentComposer
                        autoFocus
                        placeholder={__('Comment on the page…')}
                        submitLabel={__p('comment-action', 'Comment')}
                        onCancel={() => setPageComment(false)}
                        onSubmit={(values) => openThread(values, null)}
                    />
                ) : (
                    <Button
                        className={cn('self-start')}
                        size="sm"
                        variant="outline"
                        onClick={() => setPageComment(true)}
                    >
                        {__('Comment on the page')}
                    </Button>
                ))}

            {loading ? (
                <Skeleton className={cn('h-24', 'w-full')} />
            ) : error ? (
                <p className={cn('text-destructive', 'text-sm')}>
                    {__('The comments could not be loaded.')}
                </p>
            ) : (
                <>
                    {open.length === 0 && !draft && (
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__(
                                'No open comment. Select text in the page and choose “Comment”.',
                            )}
                        </p>
                    )}
                    {open.map(card)}

                    {resolved.length > 0 && (
                        <section className={cn('flex', 'flex-col', 'gap-3')}>
                            <Button
                                aria-expanded={showResolved}
                                className={cn('self-start')}
                                size="sm"
                                variant="ghost"
                                onClick={() => setShowResolved((s) => !s)}
                            >
                                {showResolved
                                    ? __('Hide the resolved ones')
                                    : __(
                                          'Show the resolved ones (%d)',
                                          resolved.length,
                                      )}
                            </Button>
                            {showResolved && resolved.map(card)}
                        </section>
                    )}

                    {orphaned.length > 0 && (
                        <section
                            aria-label={__('Orphaned')}
                            className={cn('flex', 'flex-col', 'gap-3')}
                        >
                            <h3 className={cn('font-medium', 'text-sm')}>
                                {__('Orphaned')}
                            </h3>
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {__('Their text was deleted from the page.')}
                            </p>
                            {orphaned.map(card)}
                        </section>
                    )}
                </>
            )}
        </div>
    );
}
