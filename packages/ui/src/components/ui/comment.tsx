import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
    COMMENT_DEFAULTS,
    commentSchema,
    type CommentValues,
} from '@busypeople/lib/documents/comment-schema';
import { reactionValue } from '@busypeople/lib/emoji/custom';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceErrorMessage,
    isServiceError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { shortcutModifier } from '@busypeople/lib/keyboard/platform';
import type { DocumentsCommentOutput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { EmojiPicker } from '@busypeople/ui/components/emoji-picker';
import {
    Form,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { type IReaction, Reactions } from '@busypeople/ui/components/reactions';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import {
    RichTextEditor,
    type RichTextEditorValue,
} from '@busypeople/ui/components/rich-text-editor';
import { User, UserAvatar } from '@busypeople/ui/components/user';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRelativeTime from '@busypeople/ui/hooks/i18n/use-relative-time';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil, SmilePlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

const LOGGER = '@busypeople/ui/components/comment';

/** Nothing to do on a change of a comment shown. */
const ignore = () => undefined;

/** A comment's body, as text with its mentions, links and images. */
function CommentBody({ content }: { content: unknown }) {
    return (
        <RichTextEditor
            className={cn(
                '[&_.tiptap]:p-0',
                'border-0',
                'dark:bg-transparent',
                'shadow-none',
            )}
            compact
            profile="comment"
            readOnly
            value={content as RichTextEditorValue}
            onChange={ignore}
        />
    );
}

interface ICommentComposerProps {
    autoFocus?: boolean;
    initial?: CommentValues;
    onCancel?: () => void;
    /** Sends it; throws when it can't be (said on the form). */
    onSubmit: (values: CommentValues) => Promise<void>;
    placeholder: string;
    submitLabel: string;
}

/**
 * A comment being written (a new thread, a reply, an edit): Ctrl+Enter
 * (⌘+Enter) sends it, Escape cancels it. Not sent while a file is still
 * uploading: it would be left out.
 */
function CommentComposer({
    autoFocus = false,
    initial = COMMENT_DEFAULTS,
    onCancel,
    onSubmit,
    placeholder,
    submitLabel,
}: ICommentComposerProps) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const form = useForm<CommentValues>({
        defaultValues: initial,
        resolver: zodResolver(commentSchema),
    });
    // Not a form value: the editor is still uploading a file.
    const [uploading, setUploading] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (autoFocus) {
            box.current?.querySelector<HTMLElement>('.tiptap')?.focus();
        }
    }, [autoFocus]);
    const { readOnly } = useWorkspaceState();

    // A read-only workspace: nothing to write, said in its place.
    if (readOnly) return <ReadOnlyNote />;

    const send = async (values: CommentValues) => {
        if (uploading) return;
        try {
            await onSubmit(values);
            form.reset(COMMENT_DEFAULTS);
        } catch (err) {
            getLogger(LOGGER).debug(
                'failed to send a comment',
                describeError(err),
            );
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('The comment could not be sent.'),
                });
            }
        }
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-2')}
            form={form}
            // Before the editor sees the keys: ⌘/Ctrl+Enter sends without a
            // new line first.
            onKeyDownCapture={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    e.stopPropagation();
                    void form.handleSubmit(send)();
                } else if (e.key === 'Escape' && onCancel) {
                    e.preventDefault();
                    e.stopPropagation();
                    onCancel();
                }
            }}
            onSubmit={send}
        >
            <FormRootError />
            <div ref={box}>
                <FormField
                    control={form.control}
                    label={placeholder}
                    labelClassName={cn('sr-only')}
                    name="content"
                    required
                >
                    {({ field }) => (
                        <RichTextEditor
                            compact
                            placeholder={placeholder}
                            profile="comment"
                            value={field.value as RichTextEditorValue}
                            onChange={(doc) => field.onChange(doc)}
                            onUploadingChange={setUploading}
                        />
                    )}
                </FormField>
            </div>
            <div className={cn('flex', 'gap-2', 'items-center', 'justify-end')}>
                <span
                    className={cn(
                        'mr-auto',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {__(
                        '%s + Enter to send',
                        shortcutModifier(
                            typeof navigator === 'undefined'
                                ? ''
                                : navigator.platform || navigator.userAgent,
                        ),
                    )}
                </span>
                {onCancel && (
                    <Button
                        size="sm"
                        type="button"
                        variant="ghost"
                        onClick={onCancel}
                    >
                        {__('Cancel')}
                    </Button>
                )}
                <FormSubmit disabled={uploading} size="sm">
                    {submitLabel}
                </FormSubmit>
            </div>
        </Form>
    );
}

interface ICommentItemProps {
    /** Deleted by the user: its author, or a moderator. */
    canDelete: boolean;
    /** Edited by the user: its author only. */
    canEdit: boolean;
    /** Reacted to by the user (with `onReact`). */
    canReact?: boolean;
    comment: Pick<
        DocumentsCommentOutput,
        'author' | 'created_at' | 'deleted_at' | 'edited_at'
    > &
        Partial<Pick<DocumentsCommentOutput, 'edited_via_app' | 'via_app'>> & {
            /** Its body; null once deleted (the spec says so, not its type). */
            content: DocumentsCommentOutput['content'] | null;
            reactions?: IReaction[] | null;
        };
    /** The user's id: their reactions stand out. */
    me?: string;
    /** Deletes it; throws when it can't be (said in a toast). */
    onDelete: () => Promise<void>;
    /** Saves its new body; throws when it can't be (said on the form). */
    onEdit: (content: Record<string, unknown>) => Promise<void>;
    /** Adds or removes the user's reaction. */
    onReact?: (emoji: string, on: boolean) => void;
}

/**
 * One comment: who, when (edited), what. A deleted one stays as a
 * placeholder, for the replies after it.
 */
function CommentItem({
    canDelete: deletable,
    canEdit: editable,
    canReact = false,
    comment,
    me = '',
    onDelete,
    onEdit,
    onReact,
}: ICommentItemProps) {
    const { __ } = useI18N();
    const { workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [editing, setEditing] = useState(false);
    // A read-only workspace: read only, no edit, delete nor reaction.
    const { readOnly } = useWorkspaceState();
    const canDelete = deletable && !readOnly;
    const canEdit = editable && !readOnly;
    const workspaceId = workspace?.id ?? '';
    const deleted = !!comment.deleted_at || !comment.content;
    const ago = useRelativeTime();
    const when = ago(comment.created_at);
    const reacts = canReact && !!onReact && !deleted && !readOnly;

    const remove = async () => {
        try {
            await onDelete();
        } catch (err) {
            getLogger(LOGGER).debug(
                'failed to delete a comment',
                describeError(err),
            );
            // Refused (its project archived…): the server says why.
            toast.error(
                isServiceError(err)
                    ? getServiceErrorMessage(err)
                    : __('The comment could not be deleted.'),
            );
        }
    };

    return (
        <li
            className={cn(
                'flex',
                'gap-2',
                // A former member's (their data erased): faded.
                !comment.author && 'opacity-70',
            )}
            data-former={comment.author ? undefined : true}
            data-slot="comment"
        >
            {/* No author: a former member's, a blank avatar. */}
            <UserAvatar
                api={workspacesApi}
                id={comment.author}
                size="sm"
                workspaceId={workspaceId}
            />
            <div
                className={cn('flex', 'flex-1', 'flex-col', 'gap-1', 'min-w-0')}
            >
                <div className={cn('flex', 'gap-2', 'items-start', 'text-xs')}>
                    {/* Who and when, wrapping beside the actions: these stay
                        on the first line, not one of their own. */}
                    <span
                        className={cn(
                            'flex',
                            'flex-1',
                            'flex-wrap',
                            'gap-x-2',
                            'items-baseline',
                            'min-w-0',
                        )}
                    >
                        <span className={cn('font-medium', 'text-sm')}>
                            <User
                                api={workspacesApi}
                                id={comment.author}
                                workspaceId={workspaceId}
                            />
                        </span>
                        <span className={cn('text-muted-foreground')}>
                            {when}
                            {comment.edited_at && !deleted
                                ? ` · ${__('edited')}`
                                : ''}
                        </span>
                        {!deleted && (
                            <ViaAppBadges
                                created={comment.via_app}
                                updated={comment.edited_via_app}
                            />
                        )}
                    </span>
                    {!deleted &&
                        !editing &&
                        (canEdit || canDelete || reacts) && (
                            // Taller than the line: not making it taller.
                            <span
                                className={cn(
                                    '-my-1',
                                    'flex',
                                    'gap-0.5',
                                    'shrink-0',
                                )}
                            >
                                {reacts && (
                                    <EmojiPicker
                                        custom
                                        side="top"
                                        onPick={(e) => {
                                            const value = reactionValue(e);
                                            if (value) onReact?.(value, true);
                                        }}
                                    >
                                        <Button
                                            aria-label={__('Add a reaction')}
                                            className={cn(
                                                'size-6',
                                                'text-muted-foreground',
                                                'hover:text-foreground',
                                            )}
                                            size="icon-xs"
                                            title={__('Add a reaction')}
                                            variant="ghost"
                                        >
                                            <SmilePlus
                                                className={cn('size-3.5')}
                                            />
                                        </Button>
                                    </EmojiPicker>
                                )}
                                {canEdit && (
                                    <Button
                                        aria-label={__('Edit the comment')}
                                        className={cn(
                                            'size-6',
                                            'text-muted-foreground',
                                            'hover:text-foreground',
                                        )}
                                        size="icon-xs"
                                        title={__('Edit the comment')}
                                        variant="ghost"
                                        onClick={() => setEditing(true)}
                                    >
                                        <Pencil className={cn('size-3.5')} />
                                    </Button>
                                )}
                                {canDelete && (
                                    <Button
                                        aria-label={__('Delete the comment')}
                                        className={cn(
                                            'size-6',
                                            'text-muted-foreground',
                                            'hover:text-foreground',
                                        )}
                                        confirmOnClick={{
                                            message: __(
                                                'It stays in the thread as deleted.',
                                            ),
                                            title: __('Delete this comment?'),
                                        }}
                                        size="icon-xs"
                                        title={__('Delete the comment')}
                                        variant="ghost"
                                        onClick={() => void remove()}
                                    >
                                        <Trash2 className={cn('size-3.5')} />
                                    </Button>
                                )}
                            </span>
                        )}
                </div>
                {deleted ? (
                    <p
                        className={cn(
                            'italic',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {__('Comment deleted')}
                    </p>
                ) : editing ? (
                    <CommentComposer
                        autoFocus
                        initial={{
                            content: comment.content as Record<string, unknown>,
                        }}
                        placeholder={__('Edit the comment…')}
                        submitLabel={__('Save')}
                        onCancel={() => setEditing(false)}
                        onSubmit={async (values) => {
                            await onEdit(values.content ?? {});
                            setEditing(false);
                        }}
                    />
                ) : (
                    <>
                        <CommentBody content={comment.content} />
                        <Reactions
                            canReact={reacts}
                            me={me}
                            reactions={comment.reactions}
                            onToggle={(emoji, on) => onReact?.(emoji, on)}
                        />
                    </>
                )}
            </div>
        </li>
    );
}

export {
    CommentComposer,
    type ICommentComposerProps,
    type ICommentItemProps,
    CommentItem,
};
