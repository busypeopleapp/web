import { useState } from 'react';
import { Link } from 'react-router';

import { LogOutDialog } from '@busypeople/app/layouts/log-out-dialog';
import { LeftNotice } from '@busypeople/app/pages/account/left-notice';
import { WITHOUT_WORKSPACE } from '@busypeople/lib/http/workspace-gone';
import type { UsersUserWorkspaceMembershipOutput as Membership } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronRight, FolderDown, LogOut, ShieldCheck } from 'lucide-react';

/** One of the user's workspaces: opens it, its state when not active. */
function WorkspaceRow({ membership }: { membership: Membership }) {
    const { __p } = useI18N();
    return (
        <li>
            <a
                className={cn(
                    'flex',
                    'gap-3',
                    'hover:bg-muted',
                    'items-center',
                    'px-3',
                    'py-2',
                    'rounded-md',
                )}
                data-slot="account-workspace"
                href={membership.url}
            >
                <span className={cn('flex-1', 'font-medium', 'truncate')}>
                    {membership.name}
                </span>
                {membership.state === 'locked' && (
                    <Badge variant="destructive">
                        {__p('workspace-state', 'Locked')}
                    </Badge>
                )}
                {membership.state === 'read_only' && (
                    <Badge variant="secondary">
                        {__p('workspace-state', 'Read-only')}
                    </Badge>
                )}
                <ChevronRight
                    aria-hidden
                    className={cn(
                        'shrink-0',
                        'size-4',
                        'text-muted-foreground',
                    )}
                />
            </a>
        </li>
    );
}

/**
 * The account page, on the instance's address (`admin.<app domain>`)
 * for a user signed in outside any workspace: the workspaces they are a member of, each opened at its
 * own address, their exports, and sign-out. Where they land when the
 * workspace they were in is gone, or after their data was erased from it.
 */
const Account = () => {
    const { __, __p } = useI18N();
    const { user } = useAuth();
    const { users: usersApi } = useAPI();
    const [loggingOut, setLoggingOut] = useState(false);
    const me = user?.id ?? '';

    const { data, error, loading } = useAPIQuery(
        () =>
            me
                ? usersApi.usersUserIdWorkspacesGet(me, WITHOUT_WORKSPACE)
                : Promise.resolve({ data: { memberships: [] } }),
        [me, usersApi],
        '@busypeople/app/pages/account:workspaces',
    );
    // Deleted between the server's two reads: no name nor address.
    const workspaces = (data?.memberships ?? []).filter((m) => m.name && m.url);

    let list: React.ReactNode;
    if (loading && !data) {
        list = <Skeleton className={cn('h-20', 'w-full')} />;
    } else if (error) {
        list = (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Your workspaces could not be loaded.')}
                </AlertDescription>
            </Alert>
        );
    } else if (workspaces.length === 0) {
        list = (
            <p
                className={cn('text-muted-foreground', 'text-sm')}
                data-slot="account-no-workspace"
            >
                {__(
                    'You are not a member of any workspace. Your exports are still in My exports until they expire.',
                )}
            </p>
        );
    } else {
        list = (
            <ul className={cn('-mx-3', 'flex', 'flex-col')}>
                {workspaces.map((m) => (
                    <WorkspaceRow key={m.id} membership={m} />
                ))}
            </ul>
        );
    }

    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'gap-4',
                'items-center',
                'max-w-xl',
                'w-full',
            )}
        >
            <LeftNotice />
            <Card className={cn('w-full')} data-slot="account">
                <CardHeader>
                    <CardTitle>{__('Your workspaces')}</CardTitle>
                    <CardDescription>{user?.email}</CardDescription>
                </CardHeader>
                <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                    {list}
                    <Link
                        className={cn(
                            'flex',
                            'gap-2',
                            'hover:underline',
                            'items-center',
                            'text-sm',
                        )}
                        to="/exports"
                    >
                        <FolderDown className={cn('size-4')} />
                        {__p('navigation-settings', 'My exports')}
                    </Link>
                    <Link
                        className={cn(
                            'flex',
                            'gap-2',
                            'hover:underline',
                            'items-center',
                            'text-sm',
                        )}
                        to="/preferences/security"
                    >
                        <ShieldCheck className={cn('size-4')} />
                        {__p('navigation-settings', 'Security')}
                    </Link>
                </CardContent>
                <CardFooter className={cn('flex', 'justify-end')}>
                    <Button
                        variant="outline"
                        onClick={() => setLoggingOut(true)}
                    >
                        <LogOut className={cn('size-4')} />
                        {__('Log out')}
                    </Button>
                </CardFooter>
            </Card>
            <LogOutDialog open={loggingOut} onOpenChange={setLoggingOut} />
        </div>
    );
};

export default Account;
