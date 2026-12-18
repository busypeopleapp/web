import { useEffect } from 'react';

import { leftWorkspacePath } from '@busypeople/app/pages/account/left';
import { useRootRedirectURL } from '@busypeople/app/pages/common/instance-urls';
import usePlatform from '@busypeople/app/platform/use';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * Shown when the host names a workspace that could not be resolved: no
 * workspace has this slug, or the lookup failed.
 */
const WorkspaceError = () => {
    const { __ } = useI18N();
    const { error } = useWorkspace();
    const { instanceURL, leave, reload } = usePlatform();
    // No such workspace: nowhere else in the app to send a visitor.
    const appURL = useRootRedirectURL();

    // Nowhere left to go here: to their account page on the instance's
    // pages (`admin.<app domain>`, signing in again there if needed), which
    // says why.
    useEffect(() => {
        if (error === 'erased' || error === 'gone') {
            leave(instanceURL(leftWorkspacePath(error)));
        }
    }, [error, instanceURL, leave]);

    if (error === 'unavailable') {
        return (
            <Card className={cn('max-w-xl', 'w-full')}>
                <CardHeader>
                    <CardTitle>{__('Workspace unavailable')}</CardTitle>
                    <CardDescription>
                        {__('The workspace could not be loaded.')}
                    </CardDescription>
                </CardHeader>
                <CardContent className={cn('text-sm', 'text-muted-foreground')}>
                    <p>{__('Check your connection, then reload the page.')}</p>
                </CardContent>
                <CardFooter>
                    <Button onClick={() => reload()}>
                        {__('Reload the page')}
                    </Button>
                </CardFooter>
            </Card>
        );
    }

    // Their data erased from it (here, in another tab, or by an instance
    // admin): they left it for good. Its routes refuse them now.
    if (error === 'erased') {
        return (
            <Card
                className={cn('max-w-xl', 'w-full')}
                data-slot="workspace-erased"
            >
                <CardHeader>
                    <CardTitle>
                        {__('Your data is being deleted from this workspace')}
                    </CardTitle>
                    <CardDescription>
                        {__('You are no longer a member of this workspace.')}
                    </CardDescription>
                </CardHeader>
                <CardContent className={cn('text-sm', 'text-muted-foreground')}>
                    <p>
                        {__(
                            'Your messages, comments and private content will be gone within a few minutes. Your account and your other workspaces are not affected.',
                        )}
                    </p>
                </CardContent>
            </Card>
        );
    }

    // Open, then gone: deleted, or the user removed from it. Not said
    // which. Shown until the account page opens.
    if (error === 'gone') {
        return (
            <Card className={cn('max-w-xl', 'w-full')}>
                <CardHeader>
                    <CardTitle>{__('Workspace no longer available')}</CardTitle>
                    <CardDescription>
                        {__('You can no longer use this workspace.')}
                    </CardDescription>
                </CardHeader>
                <CardContent className={cn('text-sm', 'text-muted-foreground')}>
                    <p>
                        {__(
                            'If you think this is a mistake, ask your workspace administrator.',
                        )}
                    </p>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className={cn('max-w-xl', 'w-full')}>
            <CardHeader>
                <CardTitle>{__('Workspace not found')}</CardTitle>
                <CardDescription>
                    {__('There is no workspace at this address.')}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('text-sm', 'text-muted-foreground')}>
                <p>
                    {__(
                        'Check the address, or ask your workspace administrator for the right link.',
                    )}
                </p>
            </CardContent>
            <CardFooter>
                <a
                    className={cn(
                        'hover:underline',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                    href={appURL}
                >
                    {__('Go to BusyPeople')}
                </a>
            </CardFooter>
        </Card>
    );
};

export default WorkspaceError;
