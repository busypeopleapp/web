import {
    type ReactNode,
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react';
import { createPortal } from 'react-dom';

import debounce from '@busypeople/lib/async/debounce';
import type { EditorProfile } from '@busypeople/lib/documents/profiles';
import {
    getServiceError,
    isInvalidDocumentContentError,
    isInvalidRequestError,
} from '@busypeople/lib/error/service.error';
import type { DocumentsDocumentDetailsOutputLive as LiveWriting } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { RichTextEditor } from '@busypeople/ui/components/rich-text-editor';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useCollabDocument from '@busypeople/ui/hooks/collab/use-document';
import useLiveDocument from '@busypeople/ui/hooks/collab/use-live-document';
import useLiveWriting from '@busypeople/ui/hooks/collab/use-live-writing';
import usePlainDocument from '@busypeople/ui/hooks/collab/use-plain-document';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberDisplayName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import type { CollabStatus } from '@busypeople/ui/lib/collab-session';
import type { IRichTextComments } from '@busypeople/ui/lib/rich-text-comments';
import type { ITodoTaskDefaults } from '@busypeople/ui/lib/rich-text-task';
import { cn } from '@busypeople/ui/lib/utils';

import type { Editor } from '@tiptap/core';
import { Step } from '@tiptap/pm/transform';
import { Check, CloudOff, LoaderCircle, Radio } from 'lucide-react';

interface IDocumentProps {
    /**
     * Whether the user may change it: then always editable. Never in a
     * read-only workspace.
     */
    canEdit?: boolean;
    /** A commenter (co-editing on): selects and comments, edits nothing. */
    commentOnly?: boolean;
    /** What the page does with comment threads (pages only). */
    comments?: IRichTextComments;
    /** Where its save status goes instead of over it (a page's header). */
    controlsContainer?: HTMLElement | null;
    /**
     * Identifier of the document to render.
     */
    documentId: string;
    /** Classes for the editor's frame (a page's: no border). */
    editorClassName?: string;
    /**
     * An integration writing the page live, as the page was read (then
     * followed here); left out: never.
     */
    live?: LiveWriting | null;
    /** "See the edits" of a block (see the editor's). */
    onBlockHistory?: (block: {
        id: string;
        index: number;
        type: string;
    }) => void;
    /**
     * Changed (by the user or the others): when (null for changes made
     * before it was opened) and by whom, when known.
     */
    onEdited?: (edit: { at: null | string; by: null | string }) => void;
    /**
     * Whether it holds nothing: told once its content is known, and again
     * as it changes (to leave out an empty description…).
     */
    onEmptyChange?: (empty: boolean) => void;
    /** A task was made from a to-do (the page's subtasks to read again…). */
    onTaskCreated?: (taskId: string) => void;
    /**
     * Whether some of the user's changes couldn't be sent and still wait
     * (offline, or a send that takes long): leaving now can lose them.
     */
    onUnsentChange?: (unsent: boolean) => void;
    /**
     * Placeholder shown by the editor when the document is empty.
     */
    placeholder?: string;
    /**
     * What the document is for (a task's or a milestone's description):
     * decides which blocks and marks it may hold.
     */
    profile: EditorProfile;
    /** Where a task made from a to-do goes (see the editor's). */
    taskDefaults?: false | ITodoTaskDefaults | null;
}

/** Nothing to do on a change: co-editing sends it. */
const ignore = () => undefined;

/**
 * The status shown: "saving" only when it takes a while (a quick send, at
 * each key, would make it blink).
 */
function useShownStatus(status: CollabStatus, documentId: string) {
    const [slowSave, setSlowSave] = useState(false);
    useEffect(() => {
        if (status !== 'saving') {
            setSlowSave(false);
            return;
        }
        const stop = new AbortController();
        debounce(
            `document-status:${documentId}`,
            () => setSlowSave(true),
            600,
            stop.signal,
        );
        return () => stop.abort();
    }, [status, documentId]);
    return status === 'saving' && !slowSave ? 'saved' : status;
}

/**
 * Tells when changes start waiting to be sent, then when all are saved:
 * trying again in between says nothing. Gone, it holds nothing back.
 */
function useUnsentReport(
    status: CollabStatus,
    waiting: boolean,
    onUnsentChange?: (unsent: boolean) => void,
) {
    const report = useRef(onUnsentChange);
    useEffect(() => {
        report.current = onUnsentChange;
    });
    const [unsent, setUnsent] = useState(false);
    useEffect(() => {
        if (waiting) setUnsent(true);
        else if (status === 'saved') setUnsent(false);
    }, [status, waiting]);
    useEffect(() => {
        if (!unsent) return;
        report.current?.(true);
        return () => report.current?.(false);
    }, [unsent]);
}

/** Where its saves are: a word on wide screens, an icon on small ones. */
function SaveStatus({ status: shownStatus }: { status: CollabStatus }) {
    const { __ } = useI18N();
    const statusLabel =
        shownStatus === 'saving'
            ? __('Saving…')
            : shownStatus === 'offline'
              ? __('Offline')
              : __('Saved');
    const StatusIcon =
        shownStatus === 'saving'
            ? LoaderCircle
            : shownStatus === 'offline'
              ? CloudOff
              : Check;
    return (
        <span
            aria-live="polite"
            className={cn(
                'flex',
                'items-center',
                'text-xs',
                'whitespace-nowrap',

                shownStatus === 'offline'
                    ? 'text-destructive'
                    : 'text-muted-foreground',
            )}
            data-slot="document-status"
            data-status={shownStatus}
            title={
                shownStatus === 'offline'
                    ? __('Your changes are sent once the connection is back.')
                    : statusLabel
            }
        >
            <StatusIcon
                aria-hidden
                className={cn(
                    'lg:hidden',
                    'size-4',

                    shownStatus === 'saving' && 'animate-spin',
                )}
            />
            {/* As wide as its longest word: what's beside it stays put. */}
            <span
                className={cn(
                    'lg:min-w-24',
                    'lg:not-sr-only',
                    'lg:text-right',
                    'sr-only',
                )}
            >
                {statusLabel}
            </span>
        </span>
    );
}

/** Why a save was refused: what the document holds that it may not. */
function SaveRefusals({
    refused,
    unusable,
}: {
    refused: null | string;
    unusable: boolean;
}) {
    const { __ } = useI18N();
    return (
        <>
            {refused !== null && (
                <Alert data-slot="document-refused" variant="destructive">
                    <AlertTitle>{__('Your changes were not saved')}</AlertTitle>
                    <AlertDescription>
                        {refused
                            ? __(
                                  'The document holds something it may not: %s. Remove it to save again.',
                                  refused,
                              )
                            : __(
                                  'The document holds something it may not. Remove it to save again.',
                              )}
                    </AlertDescription>
                </Alert>
            )}
            {unusable && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__(
                            "Something in the document can't be used: a file or a linked task may have been deleted, or a file comes from a chat. Remove it and save again.",
                        )}
                    </AlertDescription>
                </Alert>
            )}
        </>
    );
}

/** Loading, or failed to load. */
function DocumentLoading({ failed }: { failed: boolean }) {
    const { __ } = useI18N();
    if (failed) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Failed to load document.')}
                </AlertDescription>
            </Alert>
        );
    }
    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            <Skeleton className={cn('h-4', 'w-full')} />
            <Skeleton className={cn('h-4', 'w-3/4')} />
            <Skeleton className={cn('h-4', 'w-1/2')} />
        </div>
    );
}

/** Its save status: over it, or where the page puts it (its header). */
function StatusPlace({
    children,
    container,
}: {
    children: ReactNode;
    container?: HTMLElement | null;
}) {
    if (!children) return null;
    return container ? (
        createPortal(children, container)
    ) : (
        <div className={cn('flex', 'justify-end')}>{children}</div>
    );
}

/**
 * A document, co-edited with whoever has it open: those who may change it
 * edit it right away, their changes shared and saved as they type (a
 * status says where they are); others read it, kept up to date. The
 * others' cursors show where they are.
 */
/**
 * An editor's watcher telling whether it's empty: once it's ready, then
 * on each change (the user's, or someone else's coming in).
 */
function useEmptyWatcher(onEmptyChange?: (empty: boolean) => void) {
    const report = useRef(onEmptyChange);
    useEffect(() => {
        report.current = onEmptyChange;
    });
    return useCallback((editor: Editor | null) => {
        if (!editor) return;
        const tell = () => report.current?.(editor.isEmpty);
        tell();
        editor.on('update', tell);
    }, []);
}

const CoEditedDocument = ({
    canEdit = false,
    commentOnly = false,
    comments,
    controlsContainer,
    documentId,
    editorClassName,
    onBlockHistory,
    onEdited,
    onEmptyChange,
    onTaskCreated,
    onUnsentChange,
    placeholder,
    profile,
    taskDefaults = null,
}: IDocumentProps) => {
    const watchEmpty = useEmptyWatcher(onEmptyChange);
    // A snapshot the server refused: why (its content), or a file or a
    // linked task it can't use.
    const [refused, setRefused] = useState<null | string>(null);
    const [unusable, setUnusable] = useState(false);
    const collab = useCollabDocument(documentId, {
        canEdit,
        onEdited,
        onSnapshotError: (err) => {
            if (isInvalidDocumentContentError(err)) {
                setRefused(getServiceError(err)?.details?.[0] ?? '');
            } else if (isInvalidRequestError(err)) {
                setUnusable(true);
            }
        },
    });

    const shownStatus = useShownStatus(collab.status, documentId);
    useUnsentReport(
        collab.status,
        collab.unsent || shownStatus === 'saving',
        onUnsentChange,
    );

    // The same function from one render to the next: a new one would start
    // co-editing again, in the middle of a save.
    const startCollab = collab.onEditor;
    const onEditor = useCallback(
        (editor: Editor | null) => {
            startCollab(editor);
            watchEmpty(editor);
        },
        [startCollab, watchEmpty],
    );

    const start = collab.start;
    if (collab.error || !start) {
        return <DocumentLoading failed={collab.error} />;
    }

    const status = canEdit && <SaveStatus status={shownStatus} />;

    return (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            <StatusPlace container={controlsContainer}>{status}</StatusPlace>
            <SaveRefusals refused={refused} unusable={unusable} />
            <RichTextEditor
                className={editorClassName}
                collab={{
                    clientID: collab.clientId,
                    documentId,
                    version: start.version,
                }}
                commentOnly={commentOnly}
                comments={comments}
                // A new start (co-editing reset): a new editor.
                key={start.key}
                placeholder={placeholder}
                profile={profile}
                readOnly={!canEdit}
                taskDefaults={taskDefaults}
                value={start.content}
                onBlockHistory={onBlockHistory}
                onChange={ignore}
                onEditor={onEditor}
                onTaskCreated={onTaskCreated}
            />
        </div>
    );
};

/**
 * A document edited without co-editing (turned off in the workspace): one
 * editor at a time, saved whole a moment after each change; someone
 * else's save shows once nothing of the user's waits.
 */
const PlainDocument = ({
    canEdit = false,
    comments,
    controlsContainer,
    documentId,
    editorClassName,
    onBlockHistory,
    onEdited,
    onEmptyChange,
    onTaskCreated,
    onUnsentChange,
    placeholder,
    profile,
    taskDefaults = null,
}: IDocumentProps) => {
    const watchEmpty = useEmptyWatcher(onEmptyChange);
    const [refused, setRefused] = useState<null | string>(null);
    const [unusable, setUnusable] = useState(false);
    const plain = usePlainDocument(documentId, {
        canEdit,
        onEdited,
        onSaveError: (err) => {
            if (isInvalidDocumentContentError(err)) {
                setRefused(getServiceError(err)?.details?.[0] ?? '');
            } else if (isInvalidRequestError(err)) {
                setUnusable(true);
            }
        },
    });
    const shownStatus = useShownStatus(plain.status, documentId);
    // Offline once a save failed only: "saving" from the first key here.
    useUnsentReport(plain.status, plain.status === 'offline', onUnsentChange);
    const start = plain.start;
    // Written while co-editing was on: the steps after its latest version,
    // applied once the editor is ready (and saved, as any change).
    const catchUp = start?.catchUp;
    const onEditor = useCallback(
        (editor: Editor | null) => {
            watchEmpty(editor);
            if (!editor || !catchUp?.length) return;
            const tr = editor.state.tr;
            for (const json of catchUp) {
                try {
                    const step = Step.fromJSON(
                        editor.schema,
                        json as Record<string, unknown>,
                    );
                    if (tr.maybeStep(step).failed) break;
                } catch {
                    break;
                }
            }
            if (tr.docChanged) editor.view.dispatch(tr);
        },
        [catchUp, watchEmpty],
    );
    if (plain.error || !start) {
        return <DocumentLoading failed={plain.error} />;
    }
    return (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            <StatusPlace container={controlsContainer}>
                {canEdit && <SaveStatus status={shownStatus} />}
            </StatusPlace>
            <SaveRefusals refused={refused} unusable={unusable} />
            <RichTextEditor
                className={editorClassName}
                comments={comments}
                // Someone else's save taken in: a new editor.
                key={start.key}
                placeholder={placeholder}
                profile={profile}
                readOnly={!canEdit}
                taskDefaults={taskDefaults}
                value={start.content}
                onBlockHistory={onBlockHistory}
                onChange={plain.onChange}
                onEditor={onEditor}
                onTaskCreated={onTaskCreated}
            />
        </div>
    );
};

/**
 * A page an integration writes live, to read while it does: updated in
 * place at each of its saves.
 */
const LiveDocument = ({
    comments,
    documentId,
    editorClassName,
    onBlockHistory,
    onEdited,
    onEmptyChange,
    placeholder,
    profile,
    writer,
}: IDocumentProps & { writer: string }) => {
    const watchEmpty = useEmptyWatcher(onEmptyChange);
    const live = useLiveDocument(documentId, {
        onSaved: () => onEdited?.({ at: new Date().toISOString(), by: writer }),
    });
    const follow = live.onEditor;
    const onEditor = useCallback(
        (editor: Editor | null) => {
            follow(editor);
            watchEmpty(editor);
        },
        [follow, watchEmpty],
    );
    if (live.error || !live.start) {
        return <DocumentLoading failed={live.error} />;
    }
    return (
        <RichTextEditor
            className={editorClassName}
            comments={comments}
            placeholder={placeholder}
            profile={profile}
            readOnly
            value={live.start.content}
            onBlockHistory={onBlockHistory}
            onChange={ignore}
            onEditor={onEditor}
        />
    );
};

/**
 * Says that an integration writes the page live. Those who may edit wait
 * for its end, or edit anyway: told that changes may be lost.
 */
function LiveNotice({
    editing,
    onEdit,
    writer,
}: {
    /** The user edits it anyway. */
    editing: boolean;
    /** Edits it anyway; absent for those who may not edit. */
    onEdit?: () => void;
    writer: string;
}) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const member = useMembers(api, workspace?.id, [writer])[writer];
    const nameOf = useMemberDisplayName();
    const name = member ? nameOf(member) : __('An integration');
    return (
        <Alert
            data-slot="document-live"
            role="status"
            variant={editing ? 'warning' : undefined}
        >
            <Radio
                aria-hidden
                className={cn('motion-safe:animate-pulse', 'text-destructive')}
            />
            <AlertTitle className={cn('line-clamp-none', 'wrap-anywhere')}>
                {__('%s is writing this page live', name)}
            </AlertTitle>
            <AlertDescription>
                <p>
                    {editing
                        ? __(
                              'You are editing it at the same time: your changes may be lost.',
                          )
                        : onEdit
                          ? __(
                                'It updates by itself, and you can edit it once it is finished. If you edit it now, your changes may be lost.',
                            )
                          : __('It updates by itself.')}
                </p>
                {onEdit && !editing && (
                    <Button
                        className={cn('mt-1')}
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={onEdit}
                    >
                        {__('Edit anyway')}
                    </Button>
                )}
            </AlertDescription>
        </Alert>
    );
}

/**
 * Keeps the height of what showed while what replaces it loads (a page
 * written live, then opened normally): the reader keeps their place.
 */
function useHeldHeight(mode: string) {
    const box = useRef<HTMLDivElement>(null);
    const height = useRef(0);
    const [ready, setReady] = useState<null | string>(null);
    const settled = ready === mode;
    useEffect(() => {
        const element = box.current;
        if (!element || !settled) return;
        const watch = new ResizeObserver(() => {
            height.current = element.offsetHeight;
        });
        watch.observe(element);
        return () => watch.disconnect();
    }, [settled]);
    return {
        box,
        onReady: useCallback(() => setReady(mode), [mode]),
        style: settled ? undefined : { minHeight: height.current },
    };
}

/**
 * A document: a page co-edited with whoever has it open; a description
 * (a task's, a milestone's), or any page once co-editing is turned off in
 * the workspace (its plan), edited by one at a time with plain saves. A
 * page an integration writes live is read meanwhile, unless the user edits
 * it anyway.
 */
const Document = ({ live: known, ...props }: IDocumentProps) => {
    const { documents } = useWorkspaceSettings();
    // A read-only workspace: read only, its save status not shown.
    const { readOnly } = useWorkspaceState();
    const live = useLiveWriting(props.documentId, known);
    // The live writing the user edits through: the next one asks again.
    const [through, setThrough] = useState<null | string>(null);
    const editing = !!live && through === live.started_at;
    // Co-edited: pages only, when the workspace allows it. Descriptions
    // (tasks, milestones) are edited by one at a time, saved whole.
    const mode =
        live && !editing
            ? 'live'
            : documents.coediting && props.profile === 'page'
              ? 'coedited'
              : 'plain';
    const { box, onReady, style } = useHeldHeight(mode);
    const shown: IDocumentProps = {
        ...props,
        ...(readOnly ? { canEdit: false, commentOnly: false } : {}),
        onEmptyChange: (empty) => {
            onReady();
            props.onEmptyChange?.(empty);
        },
    };
    return (
        <div
            className={cn('flex', 'flex-col', 'gap-3')}
            ref={box}
            style={style}
        >
            {live && (
                <LiveNotice
                    editing={editing}
                    writer={live.writer}
                    onEdit={
                        shown.canEdit
                            ? () => setThrough(live.started_at)
                            : undefined
                    }
                />
            )}
            {mode === 'live' && live ? (
                <LiveDocument {...shown} writer={live.writer} />
            ) : mode === 'coedited' ? (
                <CoEditedDocument {...shown} />
            ) : (
                <PlainDocument {...shown} />
            )}
        </div>
    );
};

export { Document, type IDocumentProps };
