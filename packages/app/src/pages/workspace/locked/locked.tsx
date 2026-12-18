import { useState } from 'react';
import { Link } from 'react-router';

import { LogOutDialog } from '@busypeople/app/layouts/log-out-dialog';
import { EraseMyDataDialog } from '@busypeople/app/pages/common/erase-my-data/dialog';
import { useRequestExport } from '@busypeople/app/pages/common/exports/use-request-export';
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
import useWorkspaceMemberUpdates from '@busypeople/ui/hooks/members/use-workspace-member-updates';
import RealtimeProvider from '@busypeople/ui/hooks/realtime/provider';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceStateSync from '@busypeople/ui/hooks/workspace/use-state-sync';
import { cn } from '@busypeople/ui/lib/utils';

import { FolderDown, Lock, LogOut, Trash2 } from 'lucide-react';

/**
 * Shown instead of the app while the open workspace is locked: every
 * workspace route is refused, so nothing else of it is loaded. Leaves when
 * the workspace is active or read-only again (a realtime frame, or read
 * again), or when the user's data is erased from it (here, in another tab,
 * or by an instance admin). Deleting one's own data is the one action a
 * locked workspace allows.
 */
const Locked = () => {
    const { __, __p } = useI18N();
    const { workspace } = useWorkspace();
    const { instanceURL } = usePlatform();
    const [loggingOut, setLoggingOut] = useState(false);
    const [erasing, setErasing] = useState(false);
    const { request, requesting } = useRequestExport();
    // Their account page (their other workspaces), on the instance's pages.
    const appURL = instanceURL();
    useWorkspaceStateSync();
    useWorkspaceMemberUpdates();

    return (
        <Card className={cn('max-w-xl', 'w-full')} data-slot="workspace-locked">
            <CardHeader>
                <CardTitle className={cn('flex', 'gap-2', 'items-center')}>
                    <Lock aria-hidden className={cn('size-5')} />
                    {__('This workspace is locked')}
                </CardTitle>
                <CardDescription>{workspace?.name}</CardDescription>
            </CardHeader>
            <CardContent
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-2',
                    'text-muted-foreground',
                    'text-sm',
                )}
            >
                <p>{__('Its content is not available for now.')}</p>
                <p>
                    {__(
                        'Ask its administrator if you need to use it again. This page opens it as soon as it is unlocked.',
                    )}
                </p>
                <div
                    className={cn(
                        'border-t',
                        'flex',
                        'flex-col',
                        'gap-2',
                        'items-start',
                        'mt-2',
                        'pt-4',
                    )}
                >
                    <p>
                        {__(
                            'You can still export your data, or leave it for good and delete your data from it.',
                        )}
                    </p>
                    <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                        <Button
                            disabled={requesting}
                            size="sm"
                            variant="outline"
                            onClick={() => void request()}
                        >
                            <FolderDown className={cn('size-4')} />
                            {__('Export my data')}
                        </Button>
                        <Button
                            className={cn('text-destructive')}
                            size="sm"
                            variant="outline"
                            onClick={() => setErasing(true)}
                        >
                            <Trash2 className={cn('size-4')} />
                            {__('Delete my data from this workspace')}
                        </Button>
                    </div>
                    {/* Account-wide: works while the workspace is locked. */}
                    <Link className={cn('hover:underline')} to="/exports">
                        {__p('navigation-settings', 'My exports')}
                    </Link>
                </div>
            </CardContent>
            <CardFooter
                className={cn('flex', 'flex-wrap', 'gap-3', 'justify-between')}
            >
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
                <Button variant="outline" onClick={() => setLoggingOut(true)}>
                    <LogOut className={cn('size-4')} />
                    {__('Log out')}
                </Button>
            </CardFooter>
            <LogOutDialog open={loggingOut} onOpenChange={setLoggingOut} />
            {/* Not the members page: the workspace is locked. */}
            <EraseMyDataDialog
                canOpenMembers={false}
                open={erasing}
                onOpenChange={setErasing}
            />
        </Card>
    );
};

/** The locked page, with the socket that says when it is unlocked. */
const LockedRoute = () => (
    <RealtimeProvider>
        <Locked />
    </RealtimeProvider>
);

export default LockedRoute;
