import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import debounce from '@busypeople/lib/async/debounce';
import { collectReferences } from '@busypeople/lib/documents/references';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceErrorCode } from '@busypeople/lib/error/service.error';
import { initialsOf } from '@busypeople/lib/strings/initials';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    memberAvatarName,
    useMember,
    useMemberDisplayName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useTransport from '@busypeople/ui/hooks/transport/use';
import useAppState from '@busypeople/ui/hooks/transport/use-app-state';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import {
    cursorColor,
    documentClientId,
} from '@busypeople/ui/lib/collab-client';
import {
    CollabRefusal,
    CollabSession,
    type CollabStatus,
    type ICollabTransport,
} from '@busypeople/ui/lib/collab-session';
import {
    type IRemoteCursor,
    isRemoteTransaction,
    showRemoteCursors,
} from '@busypeople/ui/lib/rich-text-collab';

import type { Editor, JSONContent } from '@tiptap/core';
import type { Transaction } from '@tiptap/pm/state';
import { Step } from '@tiptap/pm/transform';
import { toast } from 'sonner';

/** The server forgets an editor after 45 s: said again this often. */
const JOIN_MS = 15_000;
/** Cursor moves sent at most this often. */
const AWARENESS_MS = 100;
/** Without realtime, steps read this often (while the window has focus). */
const POLL_MS = 2_000;
/** How often a due snapshot is looked for, nothing else happening. */
const SNAPSHOT_CHECK_MS = 10_000;
/** A cursor not heard of for this long is gone. */
const CURSOR_TTL_MS = 45_000;

/** Where co-editing starts: the content, and its step version. */
export interface ICollabStart {
    content: JSONContent | null;
    /** The document version that content is. */
    documentVersion: number;
    /** A new start makes a new editor: its key. */
    key: number;
    /** The latest step version, to read up to. */
    latest: number;
    /** The step version the content holds. */
    version: number;
}

/** A `document.awareness` frame's data. */
interface IAwarenessFrame {
    client_id?: string;
    document?: string;
    state?: Partial<
        Omit<IRemoteCursor, 'clientId'> & {
            /** The step version its positions are in. */
            version: number;
        }
    >;
    /** Who it is, as the server says. */
    user?: string;
}

/** Someone's cursor as they sent it: positions at a step version. */
interface ISharedCursor {
    anchor: number;
    at: number;
    color: string;
    head: number;
    name: string;
    /** Who it is: their name is read from the workspace's members. */
    user: null | string;
    version: null | number;
}

/** Maps the server's refusals to the session's. */
function refusal(err: unknown): unknown {
    const code = getServiceErrorCode(err);
    if (code === 'StaleSteps') return new CollabRefusal('stale');
    if (code === 'CollabReset') return new CollabRefusal('reset');
    return err;
}

/**
 * Maps a snapshot's refusals to the session's: any other conflict too
 * (someone else's came first), dropped quietly.
 */
function snapshotRefusal(err: unknown): unknown {
    const mapped = refusal(err);
    if (mapped !== err) return mapped;
    const status = (err as { response?: { status?: number } } | null)?.response
        ?.status;
    return status === 409 ? new CollabRefusal('stale') : err;
}

/**
 * A document co-edited with the others who have it open: loaded from its
 * latest snapshot and the steps since, kept in step with theirs (realtime
 * frames, else polling), the user's changes sent as they type (when they
 * may edit), the others' cursors shown, and a reload when co-editing must
 * start again (the user's unsent changes applied again when they can be).
 */
export default function useCollabDocument(
    documentId: string,
    {
        canEdit: mayEdit,
        onEdited,
        onSnapshotError,
    }: {
        /** Never in a read-only workspace: nothing sent there. */
        canEdit: boolean;
        /**
         * Changed (by the user or the others): when (null for changes made
         * before it was opened) and by whom, when known.
         */
        onEdited?: (edit: { at: null | string; by: null | string }) => void;
        onSnapshotError?: (err: unknown) => void;
    },
) {
    const { __ } = useI18N();
    const { documents: api, workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const { readOnly } = useWorkspaceState();
    const canEdit = mayEdit && !readOnly;
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const { request } = useReferences();
    // The platform's own way to send requests, when it has one.
    const { adapter } = useTransport();
    const { appState, page } = useAppState();
    const realtime = useRealtime();
    const workspaceId = workspace?.id ?? '';
    const clientId = documentClientId(documentId);
    const { member } = useMember(workspacesApi, workspaceId, user?.id ?? '');
    const displayName = useMemberDisplayName();
    const name = member ? displayName(member) : '';
    const color = cursorColor(user?.id ?? clientId);

    const [start, setStart] = useState<ICollabStart | null>(null);
    const [error, setError] = useState(false);
    const [round, setRound] = useState(0);
    const [status, setStatus] = useState<CollabStatus>('saved');
    // Some of the user's changes couldn't be sent, and still wait: offline
    // alone doesn't say it (reading the others' changes fails too).
    const [unsent, setUnsent] = useState(false);
    const offline = useRef(false);
    const session = useRef<CollabSession | null>(null);
    const editorRef = useRef<Editor | null>(null);
    // Unsent changes of a co-editing that started again.
    const pending = useRef<Record<string, unknown>[]>([]);
    const cursors = useRef(new Map<string, ISharedCursor>());
    // Where each was last drawn: kept while their changes are on the way.
    const placed = useRef(new Map<string, { anchor: number; head: number }>());
    // The names of the people whose cursors show, from the members.
    const [cursorUsers, setCursorUsers] = useState<string[]>([]);
    const cursorMembers = useMembers(workspacesApi, workspaceId, cursorUsers);
    const names = useRef<Record<string, { initials: string; name: string }>>(
        {},
    );
    const snapshotErrorRef = useRef(onSnapshotError);
    const editedRef = useRef(onEdited);
    // The user's own changes said at most this often (a relative time).
    const ownEditAt = useRef(0);
    useEffect(() => {
        editedRef.current = onEdited;
        snapshotErrorRef.current = onSnapshotError;
    });
    const logger = useMemo(
        () => getLogger('@busypeople/ui/hooks/collab/use-document'),
        [getLogger],
    );

    const transport = useMemo<ICollabTransport>(
        () => ({
            collab: async () =>
                (
                    await api.documentsDocumentIdCollabGet(
                        workspaceId,
                        documentId,
                    )
                ).data,
            latest: async () =>
                (
                    await api.documentsDocumentIdVersionsGet(
                        workspaceId,
                        documentId,
                        'items=0-0',
                    )
                ).data.list[0]?.version ?? 0,
            push: async (input) => {
                try {
                    return (
                        await api.documentsDocumentIdStepsPost(
                            workspaceId,
                            documentId,
                            input,
                        )
                    ).data.version;
                } catch (err) {
                    throw refusal(err);
                }
            },
            save: async (content) => {
                await api.documentsDocumentIdVersionsPost(
                    workspaceId,
                    documentId,
                    { content },
                );
            },
            snapshot: async (content, stepsVersion, options) => {
                // Going away: sent with fetch's keepalive (sendBeacon can't
                // carry the Authorization header), or as the platform's
                // own adapter sends it.
                const keepalive = options?.keepalive
                    ? {
                          ...(adapter ? {} : { adapter: 'fetch' as const }),
                          fetchOptions: { keepalive: true },
                      }
                    : undefined;
                try {
                    return (
                        await api.documentsDocumentIdVersionsPost(
                            workspaceId,
                            documentId,
                            { content, steps_version: stepsVersion },
                            keepalive,
                        )
                    ).data.version;
                } catch (err) {
                    throw snapshotRefusal(err);
                }
            },
            steps: async (since) => {
                try {
                    return (
                        await api.documentsDocumentIdStepsGet(
                            workspaceId,
                            documentId,
                            since,
                        )
                    ).data.steps;
                } catch (err) {
                    throw refusal(err);
                }
            },
        }),
        [adapter, api, documentId, workspaceId],
    );

    // Where to start: the latest snapshot (or version), then its steps.
    useEffect(() => {
        if (!workspaceId) return;
        let cancelled = false;
        setError(false);
        void (async () => {
            try {
                const state = await transport.collab();
                let content: JSONContent | null = null;
                if (state.document_version > 0) {
                    const head = (
                        await api.documentsDocumentIdVersionsGet(
                            workspaceId,
                            documentId,
                            'items=0-0',
                        )
                    ).data.list[0];
                    // Versions newest first: the snapshot is this far back.
                    const back = head
                        ? head.version - state.document_version
                        : 0;
                    const entry =
                        back <= 0
                            ? head
                            : (
                                  await api.documentsDocumentIdVersionsGet(
                                      workspaceId,
                                      documentId,
                                      `items=${back}-${back}`,
                                  )
                              ).data.list[0];
                    if (entry) {
                        const version =
                            await api.documentsDocumentIdVersionsVersionIdGet(
                                workspaceId,
                                documentId,
                                entry.id,
                            );
                        content = version.data.content as JSONContent;
                        // What it refers to, resolved in one call.
                        request(collectReferences(version.data.content));
                    }
                }
                if (cancelled) return;
                setStart({
                    content,
                    documentVersion: state.document_version,
                    key: round,
                    latest: state.version,
                    version: state.snapshot_steps,
                });
            } catch (err) {
                if (cancelled) return;
                logger.debug('failed to load document', {
                    documentId,
                    error: describeError(err),
                });
                setError(true);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [api, documentId, logger, request, round, transport, workspaceId]);

    /** Draws the others' cursors still around. */
    const drawCursors = useCallback(() => {
        const view = editorRef.current?.view;
        if (!view || editorRef.current?.isDestroyed) return;
        const now = Date.now();
        const shown: IRemoteCursor[] = [];
        for (const [id, cursor] of cursors.current) {
            if (now - cursor.at > CURSOR_TTL_MS) {
                cursors.current.delete(id);
                placed.current.delete(id);
                continue;
            }
            // Placed in this document by their version (an old client's as
            // it is). Their moves come before their changes: until these
            // arrive, where it was last drawn, so it doesn't blink.
            const place = (pos: number) =>
                session.current?.localPosition(pos, cursor.version) ?? null;
            const at = place(cursor.head);
            const from = place(cursor.anchor);
            const last = placed.current.get(id);
            const fresh = at !== null && from !== null;
            if (!fresh && !last) continue;
            const { anchor, head } = fresh ? { anchor: from, head: at } : last!;
            placed.current.set(id, { anchor, head });
            shown.push({
                anchor,
                clientId: id,
                color: cursor.color,
                head,
                initials: cursor.user
                    ? (names.current[cursor.user]?.initials ?? '')
                    : '',
                name:
                    (cursor.user ? names.current[cursor.user]?.name : '') ||
                    cursor.name,
            });
        }
        showRemoteCursors(view, shown);
    }, []);

    // Their names and initials, as their avatars have them; drawn again
    // only when one changes (the members come as a new object each time).
    const namesKey = Object.entries(cursorMembers)
        .map(([id, m]) =>
            m
                ? `${id}\t${displayName(m)}\t${initialsOf(memberAvatarName(m))}`
                : '',
        )
        .filter(Boolean)
        .sort()
        .join('\n');
    useEffect(() => {
        const next: Record<string, { initials: string; name: string }> = {};
        for (const line of namesKey ? namesKey.split('\n') : []) {
            const [id, name, initials] = line.split('\t');
            next[id] = { initials, name };
        }
        names.current = next;
        drawCursors();
    }, [drawCursors, namesKey]);

    // Where the user's cursor is, for the others.
    const lastAwareness = useRef(0);
    const awarenessTimer = useRef<null | ReturnType<typeof setTimeout>>(null);
    const sendAwareness = useCallback(() => {
        const editor = editorRef.current;
        if (!editor || editor.isDestroyed || !canEdit) return;
        // As the server has the document: the others place it by version.
        const selection = session.current?.sharedSelection();
        if (!selection) return;
        lastAwareness.current = Date.now();
        realtime.send('document.awareness', {
            client_id: clientId,
            document: documentId,
            state: { ...selection, color, name },
        });
    }, [canEdit, clientId, color, documentId, name, realtime]);
    const moved = useCallback(() => {
        if (awarenessTimer.current) return;
        const wait = Math.max(
            0,
            AWARENESS_MS - (Date.now() - lastAwareness.current),
        );
        awarenessTimer.current = setTimeout(() => {
            awarenessTimer.current = null;
            sendAwareness();
        }, wait);
    }, [sendAwareness]);

    // References of the others' changes, read once they settle.
    const referencesStop = useRef(new AbortController());
    const referencesLater = useCallback(
        () =>
            debounce(
                `document-references:${documentId}`,
                () => {
                    const editor = editorRef.current;
                    if (editor && !editor.isDestroyed) {
                        request(collectReferences(editor.getJSON()));
                    }
                },
                500,
                referencesStop.current.signal,
            ),
        [documentId, request],
    );
    // Others' changes: who changed it last (when, unless made before it was
    // opened), and their references.
    const remoteChanged = useCallback(
        (steps: { author?: null | string }[], catchingUp: boolean) => {
            editedRef.current?.({
                at: catchingUp ? null : new Date().toISOString(),
                by: steps.at(-1)?.author ?? null,
            });
            referencesLater();
        },
        [referencesLater],
    );

    // Read when needed: a change of these (the member's name loaded, the
    // realtime connection…) must not start co-editing again.
    const latest = useRef({ __, moved, remoteChanged, userId: user?.id });
    useEffect(() => {
        latest.current = { __, moved, remoteChanged, userId: user?.id };
    });
    // Stops listening to the editor co-editing ran on.
    const unlisten = useRef<(() => void) | null>(null);

    /** The editor made (or gone): co-editing runs on it. */
    const onEditor = useCallback(
        (editor: Editor | null) => {
            unlisten.current?.();
            unlisten.current = null;
            session.current?.finish();
            session.current = null;
            editorRef.current = editor;
            if (!editor || !start) return;
            const next = new CollabSession({
                clientId,
                content: start.content as null | Record<string, unknown>,
                documentVersion: start.documentVersion,
                editable: canEdit,
                onRemote: (steps, catchingUp) =>
                    latest.current.remoteChanged(steps, catchingUp),
                onReset: (unsent) => {
                    pending.current = unsent;
                    setRound((r) => r + 1);
                },
                onSnapshotError: (err) => {
                    logger.debug('snapshot refused', describeError(err));
                    snapshotErrorRef.current?.(err);
                },
                onStatus: (now) => {
                    setStatus(now);
                    // Trying again ("saving") changes nothing yet.
                    if (now === 'saving') return;
                    offline.current = now === 'offline';
                    setUnsent(offline.current && next.pending);
                },
                onVersion: drawCursors,
                schema: editor.schema,
                snapshotSteps: start.version,
                transport,
            });
            session.current = next;
            const onTransaction = ({
                transaction,
            }: {
                transaction: Transaction;
            }) => {
                if (
                    transaction.docChanged &&
                    !isRemoteTransaction(transaction)
                ) {
                    next.changed();
                    if (offline.current) setUnsent(true);
                    // Changed by the user, said now and then.
                    const now = Date.now();
                    if (now - ownEditAt.current > 5_000) {
                        ownEditAt.current = now;
                        editedRef.current?.({
                            at: new Date(now).toISOString(),
                            by: latest.current.userId ?? null,
                        });
                    }
                }
                if (transaction.selectionSet || transaction.docChanged) {
                    latest.current.moved();
                }
            };
            editor.on('transaction', onTransaction);
            unlisten.current = () => editor.off('transaction', onTransaction);
            next.attach(editor.view, start.latest);
            // Changes not sent before co-editing started again: applied
            // again where they still can be.
            const unsent = pending.current;
            pending.current = [];
            if (unsent.length) {
                const tr = editor.state.tr;
                let lost = false;
                for (const json of unsent) {
                    try {
                        const step = Step.fromJSON(editor.schema, json);
                        if (tr.maybeStep(step).failed) lost = true;
                    } catch {
                        lost = true;
                    }
                }
                if (tr.docChanged) editor.view.dispatch(tr);
                if (lost) {
                    const { __ } = latest.current;
                    toast.warning(
                        __(
                            'The document was changed elsewhere: some of your latest changes could not be kept.',
                        ),
                    );
                }
            }
            drawCursors();
        },
        [canEdit, clientId, drawCursors, logger, start, transport],
    );

    // In the document's editors; steps, cursors and saves from the others.
    const { onConnected, send, status: socket, subscribe } = realtime;
    useEffect(() => {
        if (!workspaceId) return;
        const frame = { client_id: clientId, document: documentId };
        const join = () => {
            send('document.join', frame);
            sendAwareness();
        };
        join();
        const keep = window.setInterval(join, JOIN_MS);
        const prune = window.setInterval(drawCursors, JOIN_MS);
        const stopConnected = onConnected(() => {
            join();
            // Missed while away.
            session.current?.refresh();
        });
        const stopFrames = subscribe((f) => {
            if (f.workspace !== undefined && f.workspace !== workspaceId) {
                return;
            }
            if (f.type === 'document.steps') {
                const data = f.data as
                    | undefined
                    | {
                          client_id?: string;
                          document?: string;
                          version?: number;
                      };
                if (data?.document === documentId && data.version) {
                    session.current?.remote(data.version);
                }
            } else if (f.type === 'document.awareness') {
                const data = f.data as IAwarenessFrame | undefined;
                const state = data?.state;
                if (
                    data?.document !== documentId ||
                    !data.client_id ||
                    data.client_id === clientId ||
                    !state ||
                    typeof state.head !== 'number'
                ) {
                    return;
                }
                cursors.current.set(data.client_id, {
                    anchor:
                        typeof state.anchor === 'number'
                            ? state.anchor
                            : state.head,
                    at: Date.now(),
                    color: state.color ?? '#64748b',
                    head: state.head,
                    name: state.name ?? '',
                    user: data.user ?? null,
                    version:
                        typeof state.version === 'number'
                            ? state.version
                            : null,
                });
                const who = data.user;
                if (who) {
                    setCursorUsers((list) =>
                        list.includes(who) ? list : [...list, who],
                    );
                }
                drawCursors();
            } else if (f.type === 'document.event') {
                const event = f.data as
                    undefined | { data?: { document?: string }; type?: string };
                if (
                    event?.type === 'version.created' &&
                    event.data?.document === documentId
                ) {
                    session.current?.versionSaved();
                } else if (
                    event?.type === 'live.saved' &&
                    event.data?.document === documentId
                ) {
                    session.current?.restarted();
                }
            }
        });
        return () => {
            window.clearInterval(keep);
            window.clearInterval(prune);
            stopConnected();
            stopFrames();
            send('document.leave', frame);
        };
    }, [
        clientId,
        documentId,
        drawCursors,
        onConnected,
        send,
        sendAwareness,
        subscribe,
        workspaceId,
    ]);

    // A snapshot comes due after a pause too (nobody changing it for 30 s):
    // checked now and then, not only when something is sent.
    useEffect(() => {
        const timer = window.setInterval(
            () => session.current?.sync(),
            SNAPSHOT_CHECK_MS,
        );
        return () => window.clearInterval(timer);
    }, []);

    // Without realtime: the steps read now and then.
    useEffect(() => {
        if (socket !== 'unavailable') return;
        const timer = window.setInterval(() => {
            if (appState.focused?.() ?? appState.visible()) {
                session.current?.refresh();
            }
        }, POLL_MS);
        return () => window.clearInterval(timer);
    }, [appState, socket]);

    // The page going away (closed, or hidden: it may never come back): the
    // steps not in a snapshot yet saved in one, before the server drops
    // them as abandoned.
    useEffect(() => {
        const leave = () => session.current?.leave();
        const stopLeave = appState.on('leave', leave);
        const stopHidden = appState.on('hidden', leave);
        return () => {
            stopLeave();
            stopHidden();
        };
    }, [appState]);

    // Leaving the page with changes not sent: asked first. Only a page of
    // its own can be left so.
    useEffect(() => {
        if (!page) return;
        const warn = (e: BeforeUnloadEvent) => {
            if (session.current?.pending) e.preventDefault();
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [page]);

    useEffect(
        () => () => {
            session.current?.finish();
            session.current = null;
            if (awarenessTimer.current) clearTimeout(awarenessTimer.current);
            referencesStop.current.abort();
        },
        [],
    );

    return {
        clientId,
        error,
        onEditor,
        start,
        status,
        unsent,
    };
}
