import { useEffect, useMemo, useState } from 'react';

import {
    createBatcher,
    LIVE_BATCH_MS,
    useTaskCommentEvents,
} from '@busypeople/app/pages/workspace/projects/task-events';
import type { TaskThread } from '@busypeople/app/pages/workspace/projects/tasks/comment-threads';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import { useMemberErased } from '@busypeople/ui/hooks/members/use-member';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';

interface IUseTaskThreadsOptions {
    projectId: string;
    taskId: string;
    workspaceId: string;
}

/**
 * A task's comment threads, read again when anyone comments, edits,
 * deletes or reacts (the `task.comment.*` live events, gathered in a
 * burst), or when a member's data is erased (their comments now deleted). The user's own changes show at once through `update`, until the
 * threads are read again.
 */
export function useTaskThreads({
    projectId,
    taskId,
    workspaceId,
}: IUseTaskThreadsOptions) {
    const { projects: api } = useAPI();
    const [round, setRound] = useState(0);

    // One read for a burst of events (a reply and its reactions).
    const batcher = useMemo(
        () => createBatcher(LIVE_BATCH_MS, () => setRound((r) => r + 1)),
        [],
    );
    useEffect(() => () => batcher.cancel(), [batcher]);
    useTaskCommentEvents(projectId, (event) => {
        if (event.task === taskId) batcher.add(event.thread);
    });
    useMissedChanges(() => setRound((r) => r + 1));
    useMemberErased((workspace) => {
        if (workspace === workspaceId) setRound((r) => r + 1);
    });

    const query = useAPIQuery(
        () =>
            api.projectsIdTasksTaskIdThreadsGet(workspaceId, projectId, taskId),
        [api, projectId, round, taskId, workspaceId],
        '@busypeople/app/pages/workspace/projects/tasks/use-task-threads',
    );
    const loaded = query.data?.list;
    // The threads as the user's last change left them, until read again.
    const [local, setLocal] = useState<null | {
        base: TaskThread[] | undefined;
        threads: TaskThread[];
    }>(null);
    const threads =
        local && local.base === loaded ? local.threads : (loaded ?? []);

    return {
        error: query.error,
        loading: query.loading && !query.data,
        threads,
        /** Shows a change of the user's before the threads are read again. */
        update: (change: (threads: TaskThread[]) => TaskThread[]) =>
            setLocal((prev) => ({
                base: loaded,
                threads: change(
                    prev && prev.base === loaded
                        ? prev.threads
                        : (loaded ?? []),
                ),
            })),
    };
}
