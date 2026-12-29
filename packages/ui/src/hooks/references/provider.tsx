import React from 'react';

import {
    answerKey,
    type IReference,
    referenceChunks,
    referenceKey,
    type ReferenceKind,
} from '@busypeople/lib/documents/references';
import { describeError } from '@busypeople/lib/error/describe';
import {
    type IWorkspaceMemberUpdated,
    WORKSPACE_MEMBER_UPDATED,
} from '@busypeople/lib/members/updates';
import type { DocumentsResolveOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMemberErased } from '@busypeople/ui/hooks/members/use-member';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useBurst from '@busypeople/ui/hooks/realtime/use-burst';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import ReferencesContext, {
    type IReferencesValue,
    type IResolvedByKind,
    type ReferenceHref,
    type ReferenceLinkComponent,
} from '@busypeople/ui/hooks/references/context';
import useAppState from '@busypeople/ui/hooks/transport/use-app-state';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Wait for the other items shown at once before asking. */
const BATCH_DELAY_MS = 30;

/** Wait for the rest of a burst of reference changes before asking. */
const CHANGES_DELAY_MS = 300;

/** A changed reference's kind, as frames name it, to the item's kind. */
const CHANGED_KINDS: Record<string, ReferenceKind> = {
    member: 'member',
    page: 'document',
    project: 'project',
    task: 'task',
};

/** The response's map of each kind. */
const MAPS: Record<ReferenceKind, keyof DocumentsResolveOutput> = {
    document: 'documents',
    event: 'events',
    file: 'files',
    folder: 'folders',
    group: 'groups',
    member: 'members',
    message: 'messages',
    project: 'projects',
    task: 'tasks',
};

interface IReferencesProviderProps {
    children: React.ReactNode;
    /** Where an item's chip leads; none: chips aren't links. */
    href?: ReferenceHref;
    /** The app's link, for chips. */
    linkComponent?: ReferenceLinkComponent;
    /** Goes to a page of the app, from its path. */
    openPage?: (path: string) => void;
    /** The path of a link to a page of the app; none: all lead elsewhere. */
    pageOf?: (href: string) => null | string;
}

const noHref: ReferenceHref = () => null;
const noPage = () => null;
const noOpen = () => undefined;

/**
 * Resolves the items documents refer to (members, groups, pages, folders,
 * tasks, projects): what's asked for at once goes in one call, in chunks of
 * 100. Everything known is resolved again when the window comes back in
 * focus, and tasks and projects when a project changes.
 */
const ReferencesProvider = ({
    children,
    href = noHref,
    linkComponent,
    openPage = noOpen,
    pageOf = noPage,
}: IReferencesProviderProps) => {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { subscribe } = useRealtime();
    const { appState } = useAppState();
    const workspaceId = workspace?.id;

    // What's known, by key; asked for, and waiting for the next call.
    const known = React.useRef(new Map<string, unknown>());
    const asked = React.useRef(new Map<string, IReference>());
    const pending = React.useRef(new Map<string, IReference>());
    const timer = React.useRef<null | ReturnType<typeof setTimeout>>(null);
    const [version, setVersion] = React.useState(0);

    const resolve = React.useCallback(
        async (refs: IReference[]) => {
            if (!workspaceId || !refs.length) return;
            for (const chunk of referenceChunks(refs)) {
                try {
                    const res = await api.documentsResolvePost(workspaceId, {
                        references: chunk,
                    });
                    for (const ref of chunk) {
                        const value = (
                            (res.data[MAPS[ref.kind]] ?? {}) as Record<
                                string,
                                unknown
                            >
                        )[answerKey(ref)];
                        // Left out of the answer: gone, as far as we know.
                        known.current.set(
                            referenceKey(ref),
                            value ?? { deleted: true },
                        );
                    }
                    setVersion((v) => v + 1);
                } catch (err) {
                    getLogger('@busypeople/ui/hooks/references/provider').debug(
                        'failed to resolve references',
                        { count: chunk.length, ...describeError(err) },
                    );
                }
            }
        },
        [api, getLogger, workspaceId],
    );

    const flush = React.useCallback(() => {
        timer.current = null;
        const refs = [...pending.current.values()];
        pending.current.clear();
        void resolve(refs);
    }, [resolve]);

    const request = React.useCallback(
        (refs: IReference[]) => {
            for (const ref of refs) {
                // No id (not known yet): asking for it would fail the
                // whole batch.
                if (!ref.id) continue;
                const key = referenceKey(ref);
                if (asked.current.has(key)) continue;
                asked.current.set(key, ref);
                pending.current.set(key, ref);
            }
            if (pending.current.size && !timer.current) {
                timer.current = setTimeout(flush, BATCH_DELAY_MS);
            }
        },
        [flush],
    );

    const refresh = React.useCallback(() => {
        void resolve([...asked.current.values()]);
    }, [resolve]);

    // The workspace known at last: what was asked before, resolved now.
    // Another workspace: nothing known applies (items ask again, as
    // `request` changes with it).
    const seenWorkspace = React.useRef(workspaceId);
    // A member's data erased: a former member at once, wherever they're
    // referred to (mentions, notifications, quotes).
    useMemberErased((erasedIn, user) => {
        if (erasedIn !== workspaceId) return;
        const key = referenceKey({ id: user, kind: 'member' });
        known.current.set(key, { deleted: true });
        asked.current.set(key, { id: user, kind: 'member' });
        setVersion((v) => v + 1);
    });

    React.useEffect(() => {
        if (seenWorkspace.current === workspaceId) return;
        const previous = seenWorkspace.current;
        seenWorkspace.current = workspaceId;
        if (!previous) {
            void resolve([...asked.current.values()]);
            return;
        }
        known.current.clear();
        asked.current.clear();
        pending.current.clear();
        setVersion((v) => v + 1);
    }, [resolve, workspaceId]);

    React.useEffect(
        () => () => {
            if (timer.current) clearTimeout(timer.current);
        },
        [],
    );

    // Back on the page: its references may have changed meanwhile.
    React.useEffect(() => {
        return appState.on('focus', refresh);
    }, [appState, refresh]);

    // Projects changed: the tasks and projects shown, resolved again, once
    // for a burst.
    const projectsChanged = useBurst(
        () =>
            void resolve(
                [...asked.current.values()].filter(
                    (ref) => ref.kind === 'task' || ref.kind === 'project',
                ),
            ),
    );
    useMissedChanges(refresh);

    // A project changed: its tasks and itself, resolved again. Something
    // referenced changed (`reference.changed`): that item, if shown, by
    // bursts.
    React.useEffect(() => {
        if (!workspaceId) return;
        const changed = new Map<string, IReference>();
        let timer: null | ReturnType<typeof setTimeout> = null;
        const flushChanged = () => {
            timer = null;
            const refs = [...changed.values()];
            changed.clear();
            void resolve(refs);
        };
        const note = (ref: IReference) => {
            const key = referenceKey(ref);
            // Only what's shown here.
            if (!asked.current.has(key)) return;
            changed.set(key, ref);
            timer ??= setTimeout(flushChanged, CHANGES_DELAY_MS);
        };
        const unsubscribe = subscribe((frame) => {
            if (frame.workspace !== workspaceId) return;
            if (frame.type === 'project.event') {
                projectsChanged();
                return;
            }
            // A bot may be back with its integration: no longer "Removed",
            // which no `reference.changed` says.
            if (frame.type === WORKSPACE_MEMBER_UPDATED) {
                const data = frame.data as IWorkspaceMemberUpdated | undefined;
                if (data?.bot) note({ id: data.user, kind: 'member' });
                return;
            }
            const event = frame.data as
                | undefined
                | {
                      data?: { reference?: { id?: string; kind?: string } };
                      type?: string;
                  };
            if (
                frame.type !== 'document.event' ||
                event?.type !== 'reference.changed'
            ) {
                return;
            }
            const kind = CHANGED_KINDS[event.data?.reference?.kind ?? ''];
            const id = event.data?.reference?.id;
            if (!kind || !id) return;
            note({ id, kind });
        });
        return () => {
            unsubscribe();
            if (timer) clearTimeout(timer);
        };
    }, [projectsChanged, resolve, subscribe, workspaceId]);

    const value = React.useMemo<IReferencesValue>(
        () => ({
            active: true,
            get: <K extends ReferenceKind>(
                kind: K,
                id: string,
                occurrence?: null | string,
            ) =>
                known.current.get(referenceKey({ id, kind, occurrence })) as
                    IResolvedByKind[K] | undefined,
            hidden: false,
            href,
            linkComponent: linkComponent ?? null,
            openPage,
            pageOf,
            refresh,
            request,
            version,
        }),
        [href, linkComponent, openPage, pageOf, refresh, request, version],
    );

    return (
        <ReferencesContext.Provider value={value}>
            {children}
        </ReferencesContext.Provider>
    );
};

export default ReferencesProvider;
