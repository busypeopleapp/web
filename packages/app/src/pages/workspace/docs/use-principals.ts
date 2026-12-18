import { useEffect, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import type { WorkspacesPrincipalsOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** What access can be given to, matching a search. */
export type Principals = WorkspacesPrincipalsOutput;

/** What the Share dialog knows of principals. */
export interface IPrincipals {
    /** Names of the groups, projects and chats seen so far, by id. */
    names: ReadonlyMap<string, string>;
    /** What matches the search; null until read. */
    results: null | Principals;
}

/** Wait after typing before searching. */
const SEARCH_DELAY = 250;

/** How many of each kind are listed. */
const LIMIT = 20;

/** How many of each kind are read first, to name the entries listed. */
const FIRST_LIMIT = 50;

/**
 * Searches what access can be given to (members, groups, projects, chats)
 * while `enabled`, and remembers the names seen, to name entries by id.
 */
export function usePrincipals(enabled: boolean, query: string): IPrincipals {
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [results, setResults] = useState<null | Principals>(null);
    const [names, setNames] = useState<ReadonlyMap<string, string>>(
        () => new Map(),
    );
    const [search, setSearch] = useState('');
    const workspaceId = workspace?.id;

    useEffect(() => {
        const timer = setTimeout(() => setSearch(query.trim()), SEARCH_DELAY);
        return () => clearTimeout(timer);
    }, [query]);

    useEffect(() => {
        if (!enabled || !workspaceId) return;
        const controller = new AbortController();
        api.workspacesPrincipalsGet(
            workspaceId,
            search || undefined,
            search ? LIMIT : FIRST_LIMIT,
            { signal: controller.signal },
        )
            .then((res) => {
                if (controller.signal.aborted) return;
                setResults(res.data);
                setNames((current) => {
                    const next = new Map(current);
                    for (const item of [
                        ...res.data.groups,
                        ...res.data.projects,
                        ...res.data.chats,
                    ]) {
                        if (item.name) next.set(item.id, item.name);
                    }
                    return next;
                });
            })
            .catch((err: unknown) => {
                if (controller.signal.aborted) return;
                getLogger(
                    '@busypeople/app/pages/workspace/docs/use-principals',
                ).debug('principals not searched', describeError(err));
            });
        return () => controller.abort();
    }, [api, enabled, getLogger, search, workspaceId]);

    return { names, results };
}
