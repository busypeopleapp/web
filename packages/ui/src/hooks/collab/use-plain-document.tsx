import { useCallback, useEffect, useRef, useState } from 'react';

import debounce from '@busypeople/lib/async/debounce';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isInvalidDocumentContentError,
    isInvalidRequestError,
} from '@busypeople/lib/error/service.error';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useBurst from '@busypeople/ui/hooks/realtime/use-burst';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import type { CollabStatus } from '@busypeople/ui/lib/collab-session';

import type { JSONContent } from '@tiptap/core';

/** A change is saved this long after the last keystroke. */
const SAVE_AFTER_MS = 1_000;
/** A failed save is tried again this long after. */
const RETRY_MS = 10_000;

/** What a plain document starts from: its content, and its version. */
export interface IPlainStart {
    /**
     * Steps co-edited after its latest version (written while co-editing
     * was on): applied over `content` once the editor is ready, then saved
     * as a version.
     */
    catchUp: unknown[];
    content: JSONContent | null;
    /** A new start makes a new editor: its key. */
    key: number;
    /** The version that content is (0: none yet). */
    version: number;
}

/**
 * A document edited without co-editing (turned off in the workspace): its
 * latest version, saved whole as a new version a moment after each change.
 * Someone else's save is taken in when nothing of the user's is waiting;
 * otherwise the last save wins.
 */
export default function usePlainDocument(
    documentId: string,
    {
        canEdit: mayEdit,
        onEdited,
        onSaveError,
    }: {
        /** Never in a read-only workspace: nothing saved there. */
        canEdit: boolean;
        onEdited?: (edit: { at: null | string; by: null | string }) => void;
        /** A save refused for its content, or something it can't use. */
        onSaveError?: (err: unknown) => void;
    },
) {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { readOnly } = useWorkspaceState();
    const canEdit = mayEdit && !readOnly;
    const { user } = useAuth();
    const { subscribe } = useRealtime();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';
    const userId = user?.id ?? null;
    const [start, setStart] = useState<IPlainStart | null>(null);
    const [error, setError] = useState(false);
    const [status, setStatus] = useState<CollabStatus>('saved');
    const [round, setRound] = useState(0);
    // The content waiting to be saved, and the version last known.
    const pending = useRef<JSONContent | null>(null);
    const known = useRef(0);
    const saving = useRef(false);
    // Itself, to try again (a retry, or what came meanwhile).
    const saveAgain = useRef<() => void>(() => undefined);
    const editedRef = useRef(onEdited);
    const saveErrorRef = useRef(onSaveError);
    useEffect(() => {
        editedRef.current = onEdited;
        saveErrorRef.current = onSaveError;
    });

    /**
     * Steps co-edited since the latest version, when it's the co-editing
     * snapshot they follow (none once a plain save made a newer one).
     */
    const coEdited = useCallback(
        async (version: number): Promise<unknown[]> => {
            let state;
            try {
                state = (
                    await api.documentsDocumentIdCollabGet(
                        workspaceId,
                        documentId,
                    )
                ).data;
            } catch {
                return []; // Never co-edited.
            }
            if (
                state.document_version !== version ||
                state.version <= state.snapshot_steps
            ) {
                return [];
            }
            const steps: unknown[] = [];
            let since = state.snapshot_steps;
            while (since < state.version) {
                const read = (
                    await api.documentsDocumentIdStepsGet(
                        workspaceId,
                        documentId,
                        since,
                    )
                ).data.steps;
                if (read.length === 0) break;
                steps.push(...read.map((s) => s.step));
                since += read.length;
            }
            return steps;
        },
        [api, documentId, workspaceId],
    );

    /** The latest version: its number and, when asked, its content. */
    const latest = useCallback(
        async (withContent: boolean) => {
            const head = (
                await api.documentsDocumentIdVersionsGet(
                    workspaceId,
                    documentId,
                    'items=0-0',
                )
            ).data.list[0];
            if (!head || !withContent) {
                return { content: null, version: head?.version ?? 0 };
            }
            const version = await api.documentsDocumentIdVersionsVersionIdGet(
                workspaceId,
                documentId,
                head.id,
            );
            return {
                content: version.data.content as JSONContent,
                version: head.version,
            };
        },
        [api, documentId, workspaceId],
    );

    // Its latest version, again on each new round (someone else saved).
    useEffect(() => {
        if (!workspaceId) return;
        let cancelled = false;
        setError(false);
        latest(true)
            .then(async (found) => ({
                ...found,
                catchUp: await coEdited(found.version).catch(() => []),
            }))
            .then(
                (found) => {
                    if (cancelled) return;
                    known.current = found.version;
                    setStart({ ...found, key: round });
                },
                (err: unknown) => {
                    if (cancelled) return;
                    getLogger(
                        '@busypeople/ui/hooks/collab/use-plain-document',
                    ).debug('failed to load document', {
                        documentId,
                        error: describeError(err),
                    });
                    setError(true);
                },
            );
        return () => {
            cancelled = true;
        };
    }, [coEdited, documentId, getLogger, latest, round, workspaceId]);

    /** Saves what's waiting, if anything; tried again later on failure. */
    const save = useCallback(async () => {
        const content = pending.current;
        if (!content || saving.current) return;
        saving.current = true;
        pending.current = null;
        setStatus('saving');
        let failed = false;
        try {
            const res = await api.documentsDocumentIdVersionsPost(
                workspaceId,
                documentId,
                { content },
            );
            known.current = Math.max(known.current, res.data.version);
            editedRef.current?.({
                at: new Date().toISOString(),
                by: userId,
            });
            setStatus(pending.current ? 'saving' : 'saved');
        } catch (err) {
            getLogger('@busypeople/ui/hooks/collab/use-plain-document').debug(
                'failed to save document',
                { documentId, error: describeError(err) },
            );
            if (
                isInvalidDocumentContentError(err) ||
                isInvalidRequestError(err)
            ) {
                // Refused for what it holds: said, not sent again as is.
                saveErrorRef.current?.(err);
                setStatus('saved');
            } else {
                // Kept (unless newer came), tried again later.
                failed = true;
                pending.current ??= content;
                setStatus('offline');
                window.setTimeout(() => saveAgain.current(), RETRY_MS);
            }
        } finally {
            saving.current = false;
        }
        // Changed meanwhile: saved too. After a failure, only later: at
        // once, it would be sent again and again without a pause.
        if (pending.current && !failed) saveAgain.current();
    }, [api, documentId, getLogger, userId, workspaceId]);
    useEffect(() => {
        saveAgain.current = () => void save();
    }, [save]);

    /** The user changed it: saved a moment after they stop. */
    const onChange = useCallback(
        (content: JSONContent) => {
            if (!canEdit) return;
            pending.current = content;
            setStatus('saving');
            debounce(
                `plain-document:${documentId}`,
                () => void save(),
                SAVE_AFTER_MS,
            );
        },
        [canEdit, documentId, save],
    );

    // Left with a change waiting (another page…): saved now.
    useEffect(
        () => () => {
            if (pending.current) void save();
        },
        [save],
    );

    // Someone else saved: taken in when nothing of the user's waits.
    const savedElsewhere = useBurst(() => {
        if (!workspaceId) return;
        latest(false).then(
            ({ version }) => {
                // The user's own save, or theirs is waiting: left as is.
                if (version <= known.current) return;
                if (pending.current || saving.current) return;
                editedRef.current?.({ at: new Date().toISOString(), by: null });
                setRound((r) => r + 1);
            },
            (err: unknown) =>
                getLogger(
                    '@busypeople/ui/hooks/collab/use-plain-document',
                ).debug('failed to read the latest version', {
                    documentId,
                    error: describeError(err),
                }),
        );
    });
    useMissedChanges(savedElsewhere);
    useEffect(() => {
        if (!workspaceId) return;
        return subscribe((frame) => {
            const event = frame.data as
                undefined | { data?: { document?: string }; type?: string };
            if (
                frame.type !== 'document.event' ||
                event?.type !== 'version.created' ||
                event.data?.document !== documentId
            ) {
                return;
            }
            savedElsewhere();
        });
    }, [documentId, savedElsewhere, subscribe, workspaceId]);

    return { error, onChange, start, status };
}
