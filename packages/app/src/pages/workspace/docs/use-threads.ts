import { useEffect, useState } from 'react';

import type { DocumentsThreadOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import { useMemberErased } from '@busypeople/ui/hooks/members/use-member';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

export type Thread = DocumentsThreadOutput;

/**
 * A page's comment threads, read again when they change (anyone's comment,
 * reply, edit, deletion, resolution: a `comments.changed` live event), when
 * a member's data is erased (their comments now deleted), or when asked.
 */
export function useThreads(documentId: string) {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { subscribe } = useRealtime();
    const workspaceId = workspace?.id ?? '';
    const [round, setRound] = useState(0);

    useEffect(() => {
        if (!workspaceId) return;
        return subscribe((frame) => {
            const event = frame.data as
                undefined | { data?: { document?: string }; type?: string };
            if (
                frame.type === 'document.event' &&
                frame.workspace === workspaceId &&
                event?.type === 'comments.changed' &&
                event.data?.document === documentId
            ) {
                setRound((r) => r + 1);
            }
        });
    }, [documentId, subscribe, workspaceId]);
    useMissedChanges(() => setRound((r) => r + 1));

    useMemberErased((workspace) => {
        if (workspace === workspaceId) setRound((r) => r + 1);
    });

    const query = useAPIQuery(
        () => api.documentsDocumentIdThreadsGet(workspaceId, documentId),
        [api, documentId, round, workspaceId],
        '@busypeople/app/pages/workspace/docs/use-threads',
    );
    return {
        error: query.error,
        loading: query.loading && !query.data,
        reload: () => setRound((r) => r + 1),
        threads: query.data?.list ?? [],
    };
}
