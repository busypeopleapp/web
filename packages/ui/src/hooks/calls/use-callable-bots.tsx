import type { WorkspacesWorkspaceMemberOutput as Member } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** More bots than a workspace has. */
const RANGE = 'items=0-99';

/**
 * The workspace's bots that can be invited to a call, by name; read while
 * `enabled`. `null` until read. None on an older server, which doesn't say
 * which ones can.
 */
export default function useCallableBots(enabled = true): {
    bots: Member[] | null;
    failed: boolean;
} {
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const { data, error } = useAPIQuery(
        () =>
            enabled && workspaceId
                ? api.workspacesMembersGet(
                      workspaceId,
                      RANGE,
                      undefined,
                      undefined,
                      undefined,
                      undefined,
                      undefined,
                      undefined,
                      undefined,
                      undefined,
                      'bot',
                      true,
                  )
                : Promise.resolve({ data: null }),
        [api, enabled, workspaceId],
        '@busypeople/ui/hooks/calls:callable-bots',
    );
    return {
        bots: data?.list.filter((m) => m.bot?.can_join_calls) ?? null,
        failed: !!error && !data,
    };
}
