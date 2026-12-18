import { useEffect, useMemo, useRef } from 'react';

import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** An integration was added, set up, updated, approved… (admins only). */
const INTEGRATION_UPDATED = 'workspace.integration.updated';

/** An integration was removed (admins only). */
const INTEGRATION_DELETED = 'workspace.integration.deleted';

/**
 * What each scope allows, as the server words it (translated): by scope.
 * Empty while loading, or when it can't be read.
 */
export function useScopeDescriptions(): ReadonlyMap<string, string> {
    const { integrations: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const { data } = useAPIQuery(
        () =>
            workspaceId
                ? api.integrationsScopesGet(workspaceId)
                : Promise.resolve({ data: null }),
        [api, workspaceId],
        '@busypeople/app/pages/workspace/integrations:scopes',
    );
    return useMemo(
        () => new Map(data?.list.map((s) => [s.scope, s.description]) ?? []),
        [data],
    );
}

/**
 * Calls `onUpdated` with the id of an integration changed anywhere, and
 * `onDeleted` with one removed, in the current workspace, while mounted.
 */
export function useIntegrationFrames({
    onDeleted,
    onUpdated,
}: {
    onDeleted: (id: string) => void;
    onUpdated: (id: string) => void;
}): void {
    const { subscribe } = useRealtime();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const latest = useRef({ onDeleted, onUpdated });
    useEffect(() => {
        latest.current = { onDeleted, onUpdated };
    });
    useEffect(
        () =>
            subscribe((frame) => {
                if (!frame.workspace || frame.workspace !== workspaceId) return;
                const id = (frame.data as undefined | { id?: string })?.id;
                if (!id) return;
                if (frame.type === INTEGRATION_UPDATED) {
                    latest.current.onUpdated(id);
                } else if (frame.type === INTEGRATION_DELETED) {
                    latest.current.onDeleted(id);
                }
            }),
        [subscribe, workspaceId],
    );
}
