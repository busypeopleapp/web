import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { StartHereEditor } from '@busypeople/app/pages/workspace/docs/start-here-editor';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The pages every newcomer reads first, for workspace admins: shown at
 * the top of their Home, before those of their groups and projects.
 */
const WorkspaceStartHere = () => {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    // The server's rule: an admin by membership.
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const workspaceId = workspace?.id ?? '';
    useCompactPage({
        description: __(
            'What every newcomer reads first, at the top of their Home.',
        ),
        title: __('Pages to read first'),
    });
    // False while checked too: a note, not a redirect.
    if (!isAdmin) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Only workspace admins can choose these pages.')}
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <Card className={cn('max-w-2xl')}>
            <CardHeader>
                <CardTitle>{__('For everyone')}</CardTitle>
                <CardDescription>
                    {__(
                        'Newcomers read these first, in this order, then those of their groups and projects (set in each group and project). Each sees only the pages they can open.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <StartHereEditor
                    list={{
                        list: () =>
                            api.documentsStartHereGet(workspaceId, true),
                        order: (ids) =>
                            api.documentsStartHereOrderPut(workspaceId, {
                                ids,
                            }),
                        pin: (id) =>
                            api.documentsDocumentIdStartHerePut(
                                workspaceId,
                                id,
                            ),
                        unpin: (id) =>
                            api.documentsDocumentIdStartHereDelete(
                                workspaceId,
                                id,
                            ),
                    }}
                    listKey={workspaceId}
                />
            </CardContent>
        </Card>
    );
};

export default WorkspaceStartHere;
