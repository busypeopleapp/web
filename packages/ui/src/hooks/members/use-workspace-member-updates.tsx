import React from 'react';

import {
    type IWorkspaceMemberErased,
    type IWorkspaceMemberUpdated,
    WORKSPACE_MEMBER_ERASED,
    WORKSPACE_MEMBER_UPDATED,
} from '@busypeople/lib/members/updates';
import useAuth from '@busypeople/ui/hooks/auth/use';
import {
    eraseMember,
    refreshMembers,
    updateMember,
} from '@busypeople/ui/hooks/members/use-member';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Follows the members changed anywhere, into the member cache and what
 * shows members: names and positions (the `workspace.member.updated`
 * realtime frame, by an admin or the member), and members whose data was
 * erased (`workspace.member_erased`: a former member from now on). When
 * some were missed, the members shown are read again. The
 * user's own erasure (another tab, an instance admin) leaves the
 * workspace. Call it once, under a `RealtimeProvider`.
 */
export default function useWorkspaceMemberUpdates() {
    const { subscribe } = useRealtime();
    const { user } = useAuth();
    const { leave, workspace } = useWorkspace();
    const me = user?.id;
    const workspaceId = workspace?.id;
    React.useEffect(
        () =>
            subscribe((frame) => {
                if (!frame.workspace) return;
                if (frame.type === WORKSPACE_MEMBER_UPDATED) {
                    const data = frame.data as
                        IWorkspaceMemberUpdated | undefined;
                    if (data?.user) updateMember(frame.workspace, data);
                    return;
                }
                if (frame.type === WORKSPACE_MEMBER_ERASED) {
                    const data = frame.data as
                        IWorkspaceMemberErased | undefined;
                    if (!data?.user) return;
                    if (data.user === me && frame.workspace === workspaceId) {
                        leave?.('erased');
                        return;
                    }
                    eraseMember(frame.workspace, data.user);
                }
            }),
        [leave, me, subscribe, workspaceId],
    );
    useMissedChanges(() => {
        if (workspaceId) refreshMembers(workspaceId);
    });
}
