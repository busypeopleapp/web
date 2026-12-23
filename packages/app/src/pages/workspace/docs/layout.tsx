import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Outlet } from 'react-router';

import { DocsActionsProvider } from '@busypeople/app/pages/workspace/docs/actions';
import { DocsTree } from '@busypeople/app/pages/workspace/docs/tree';
import {
    DocsContext,
    type IDocsContext,
    itemChange,
    levelChange,
    LABELS_CHANGE,
    SHARED_CHANGE,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import { documentEventTargets } from '@busypeople/lib/documents/events';
import { describeError } from '@busypeople/lib/error/describe';
import useAsyncStorage from '@busypeople/ui/hooks/async-storage/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useDashboardPanel from '@busypeople/ui/hooks/dashboard/use-panel';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Wait for the rest of a burst of changes before reading again. */
const CHANGES_DELAY_MS = 200;

/**
 * The documents area: the tree of folders and pages in the sidebar's panel
 * (the documents module's slot), the folder or page opened beside it, edge
 * to edge. Live changes read again the tree levels and items they touch;
 * changes of access, and coming back to the window, everything. The
 * actions on folders and pages (their menus') are run here.
 */
const DocsLayout = () => {
    const { subscribe } = useRealtime();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const storage = useAsyncStorage();
    const panel = useDashboardPanel();
    const [round, setRound] = useState(0);
    const [changes, setChanges] = useState<ReadonlyMap<string, number>>(
        () => new Map(),
    );
    const pending = useRef<{ keys: Set<string>; wide: boolean }>({
        keys: new Set(),
        wide: false,
    });
    const timer = useRef<null | ReturnType<typeof setTimeout>>(null);
    const [expanded, setExpanded] = useState<ReadonlySet<string>>(
        () => new Set(),
    );

    const refresh = useCallback(() => setRound((r) => r + 1), []);
    const reveal = useCallback((ids: string[]) => {
        setExpanded((current) => {
            if (ids.every((id) => current.has(id))) return current;
            return new Set([...current, ...ids]);
        });
    }, []);
    const toggle = useCallback((id: string) => {
        setExpanded((current) => {
            const next = new Set(current);
            if (!next.delete(id)) next.add(id);
            return next;
        });
    }, []);

    // The folders left open, in this browser: read once, then kept as they
    // open and close (not before read, which would forget them).
    const stateKey =
        workspaceId && user?.id ? `docs-tree-${workspaceId}-${user.id}` : null;
    const [restored, setRestored] = useState<null | string>(null);
    useEffect(() => {
        if (!stateKey) return;
        let cancelled = false;
        const log = getLogger('@busypeople/app/pages/workspace/docs/layout');
        storage
            .getOrDefault<string[]>(stateKey, [])
            .then((ids) => {
                if (cancelled) return;
                if (Array.isArray(ids) && ids.length) {
                    setExpanded((current) => new Set([...current, ...ids]));
                }
            })
            .catch((err: unknown) => {
                log.debug('open folders not read', describeError(err));
            })
            .finally(() => {
                if (!cancelled) setRestored(stateKey);
            });
        return () => {
            cancelled = true;
        };
    }, [getLogger, stateKey, storage]);
    useEffect(() => {
        if (!stateKey || restored !== stateKey) return;
        storage.set(stateKey, [...expanded], null).catch((err: unknown) => {
            getLogger('@busypeople/app/pages/workspace/docs/layout').debug(
                'open folders not kept',
                describeError(err),
            );
        });
    }, [expanded, getLogger, restored, stateKey, storage]);

    // Changes pushed on the socket, applied by bursts.
    useEffect(() => {
        if (!workspaceId) return;
        const apply = () => {
            timer.current = null;
            const { keys, wide } = pending.current;
            pending.current = { keys: new Set(), wide: false };
            if (wide) setRound((r) => r + 1);
            if (!keys.size) return;
            setChanges((current) => {
                const next = new Map(current);
                for (const key of keys) next.set(key, (next.get(key) ?? 0) + 1);
                return next;
            });
        };
        const unsubscribe = subscribe((frame) => {
            if (
                frame.type !== 'document.event' ||
                frame.workspace !== workspaceId
            ) {
                return;
            }
            const targets = documentEventTargets(frame.data);
            for (const level of targets.levels) {
                pending.current.keys.add(levelChange(level));
            }
            for (const id of targets.items) {
                pending.current.keys.add(itemChange(id));
            }
            if (targets.shared) pending.current.keys.add(SHARED_CHANGE);
            if (targets.labels) pending.current.keys.add(LABELS_CHANGE);
            if (targets.wide) pending.current.wide = true;
            timer.current ??= setTimeout(apply, CHANGES_DELAY_MS);
        });
        return () => {
            unsubscribe();
            if (timer.current) clearTimeout(timer.current);
            timer.current = null;
        };
    }, [subscribe, workspaceId]);

    useMissedChanges(refresh);

    // Access given through a group, project or chat sends nothing: what's
    // shown is read again on coming back to the window.
    useEffect(() => {
        window.addEventListener('focus', refresh);
        return () => window.removeEventListener('focus', refresh);
    }, [refresh]);

    const context = useMemo<IDocsContext>(
        () => ({ changes, refresh, reveal, round }),
        [changes, refresh, reveal, round],
    );

    return (
        <DocsContext.Provider value={context}>
            <DocsActionsProvider>
                {panel &&
                    createPortal(
                        <DocsTree
                            changes={changes}
                            expanded={expanded}
                            round={round}
                            onChanged={refresh}
                            onReveal={reveal}
                            onToggle={toggle}
                        />,
                        panel,
                    )}
                <Outlet />
            </DocsActionsProvider>
        </DocsContext.Provider>
    );
};

export default DocsLayout;
