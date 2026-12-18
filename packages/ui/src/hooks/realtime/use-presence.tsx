import React from 'react';

import type { IPresence } from '@busypeople/lib/realtime/presence';
import useAPI from '@busypeople/ui/hooks/api/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

// People per `GET /realtime/presence`, to keep its URL short.
const BATCH = 50;
// How long the people asked for are gathered before fetching them.
const GATHER_MS = 20;

type PresenceStore = ReturnType<typeof useRealtime>['presence'];

/**
 * People to fetch, gathered from every `usePresence` of the page (an
 * avatar asks for one person) into few requests, by workspace.
 */
const gathering = new Map<
    string,
    {
        api: ReturnType<typeof useAPI>['realtime'];
        presence: PresenceStore;
        timer: ReturnType<typeof setTimeout>;
        users: Set<string>;
    }
>();

function fetchSoon(
    api: ReturnType<typeof useAPI>['realtime'],
    workspaceId: string,
    presence: PresenceStore,
    users: string[],
) {
    let pending = gathering.get(workspaceId);
    if (!pending) {
        pending = {
            api,
            presence,
            timer: setTimeout(() => {
                const { users: all } = gathering.get(workspaceId)!;
                gathering.delete(workspaceId);
                const list = [...all];
                for (let i = 0; i < list.length; i += BATCH) {
                    const batch = list.slice(i, i + BATCH);
                    api.realtimePresenceGet(workspaceId, batch)
                        .then((res) => presence.set(res.data.list))
                        .catch(() => presence.untake(batch));
                }
            }, GATHER_MS),
            users: new Set(),
        };
        gathering.set(workspaceId, pending);
    }
    for (const user of users) pending.users.add(user);
}

/**
 * The presence of these people, by user id: fetched once per person while
 * the socket is open (gathered with the other people the page asks for,
 * in a few requests), then kept up by `presence` frames. Empty when
 * realtime is disabled (hide presence then); a person is missing until
 * known.
 */
export default function usePresence(
    users: string[],
): Readonly<Record<string, IPresence | undefined>> {
    const { presence, status } = useRealtime();
    const { realtime: api } = useAPI();
    const { workspace } = useWorkspace();
    const version = React.useSyncExternalStore(
        presence.subscribe,
        presence.snapshot,
    );
    const key = [...new Set(users)].sort().join(',');
    const workspaceId = workspace?.id;

    React.useEffect(() => {
        if (status !== 'open' || !workspaceId || !key) return;
        const missing = presence.take(key.split(','));
        if (missing.length) fetchSoon(api, workspaceId, presence, missing);
        // `version` changes on invalidate: fetch again after a reconnect.
    }, [api, key, presence, status, /* effect dep */ version, workspaceId]);

    // Read on every render: `version` re-renders on each store change.
    if (status === 'unavailable' || !key) return {};
    return Object.fromEntries(
        key.split(',').map((user) => [user, presence.get(user)]),
    );
}
