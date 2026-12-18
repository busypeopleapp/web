import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useRemindersVersion from '@busypeople/ui/hooks/reminders/use-version';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * How many of the user's reminders are overdue in the workspace, for the
 * "My reminders" badge: read on load, and again when they change.
 */
export function useOverdueReminders(): number {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const version = useRemindersVersion();
    const workspaceId = workspace?.id ?? '';
    const { data } = useAPIQuery(
        () =>
            workspaceId
                ? api.documentsRemindersCountGet(workspaceId, 'overdue')
                : Promise.resolve({ data: { count: 0 } }),
        [api, version, workspaceId],
        '@busypeople/app/layouts/use-overdue-reminders',
    );
    return data?.count ?? 0;
}
