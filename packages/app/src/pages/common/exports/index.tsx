import { Link } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { ExportState } from '@busypeople/app/pages/common/exports/status';
import { useDownloadExport } from '@busypeople/app/pages/common/exports/use-download-export';
import { useExports } from '@busypeople/app/pages/common/exports/use-exports';
import { useRequestExport } from '@busypeople/app/pages/common/exports/use-request-export';
import usePlatform from '@busypeople/app/platform/use';
import { type DataExport, exportStatus } from '@busypeople/lib/exports/exports';
import { WITHOUT_WORKSPACE } from '@busypeople/lib/http/workspace-gone';
import { formatDateTimeLocalized } from '@busypeople/lib/time/format';
import { DateTime } from '@busypeople/lib/time/types';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { ArrowLeft, FolderDown, RotateCcw } from 'lucide-react';

/** Where the user asks for an export, in a workspace's preferences. */
const EXPORT_ANCHOR = '/preferences#export';

/**
 * The user's exports, account-wide: one per row, its workspace, when it was
 * asked and where it is (being prepared, ready to download until it
 * expires, failed). Works with or without an open workspace (opened from a
 * mail on the instance's address, after leaving one), and in a locked one,
 * where it stands alone with a way back.
 */
const Exports = () => {
    const { __, __p, locale } = useI18N();
    const { user } = useAuth();
    const { users: usersApi } = useAPI();
    const { workspace } = useWorkspace();
    const { workspaceURL } = usePlatform();
    const { locked } = useWorkspaceState();
    // Alone on its page, without the app around it: in a locked workspace,
    // or on the instance's account page (no workspace, not an admin).
    const standalone = locked || (!workspace && !user?.instance_admin);
    const { error, exports, loading, reload } = useExports();
    const { download, downloading } = useDownloadExport();
    const { request, requesting } = useRequestExport(reload);
    const me = user?.id ?? '';

    useCompactPage({
        description: __(
            'Archives of your data, to download for 7 days once ready.',
        ),
        title: __p('navigation-settings', 'My exports'),
    });

    // The workspaces the user is still a member of: a failed export is
    // asked again from there.
    const { data: memberships } = useAPIQuery(
        () =>
            me
                ? usersApi.usersUserIdWorkspacesGet(me, WITHOUT_WORKSPACE)
                : Promise.resolve({ data: { memberships: [] } }),
        [me, usersApi],
        '@busypeople/app/pages/common/exports:memberships',
    );
    const slugOf = new Map(
        (memberships?.memberships ?? []).map((m) => [m.id, m.slug]),
    );

    // Asked again: here for the open workspace, else in its preferences.
    const askAgain = (e: DataExport) => {
        if (e.user !== me || !e.workspace) return null;
        if (e.workspace === workspace?.id) {
            return (
                <Button
                    disabled={requesting}
                    size="sm"
                    variant="outline"
                    onClick={() => void request()}
                >
                    <RotateCcw className={cn('size-4')} />
                    {__('Ask again')}
                </Button>
            );
        }
        const slug = slugOf.get(e.workspace);
        if (!slug) return null;
        return (
            <Button asChild size="sm" variant="outline">
                <a href={workspaceURL(slug, EXPORT_ANCHOR)}>
                    <RotateCcw className={cn('size-4')} />
                    {__('Ask again')}
                </a>
            </Button>
        );
    };

    let body: React.ReactNode;
    if (loading) {
        body = <Skeleton className={cn('h-40', 'rounded-xl')} />;
    } else if (error) {
        body = (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Your exports could not be loaded.')}
                </AlertDescription>
            </Alert>
        );
    } else if (exports.length === 0) {
        body = (
            <div
                className={cn(
                    'border',
                    'flex',
                    'flex-col',
                    'gap-2',
                    'items-center',
                    'p-8',
                    'rounded-xl',
                    'text-center',
                    'text-muted-foreground',
                    'text-sm',
                )}
                data-slot="exports-empty"
            >
                <FolderDown aria-hidden className={cn('size-5')} />
                <p>{__('No export yet.')}</p>
                <p>
                    {__(
                        'Ask for one in the preferences of a workspace you are a member of: it holds your data from that workspace.',
                    )}
                </p>
                {workspace && !locked && (
                    <Link
                        className={cn('font-medium', 'underline')}
                        to={EXPORT_ANCHOR}
                    >
                        {__('Export my data from this workspace')}
                    </Link>
                )}
            </div>
        );
    } else {
        body = (
            <ul
                aria-label={__p('navigation-settings', 'My exports')}
                className={cn('border', 'divide-y', 'rounded-xl')}
            >
                {exports.map((e) => (
                    <li
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-x-4',
                            'gap-y-2',
                            'items-center',
                            'px-4',
                            'py-3',
                        )}
                        data-slot="export-row"
                        data-status={exportStatus(e)}
                        key={e.id}
                    >
                        <div
                            className={cn(
                                'flex',
                                'flex-1',
                                'flex-col',
                                'gap-0.5',
                                'min-w-48',
                            )}
                        >
                            <span
                                className={cn(
                                    'flex',
                                    'flex-wrap',
                                    'font-medium',
                                    'gap-2',
                                    'items-center',
                                    'text-sm',
                                )}
                            >
                                {e.workspace_name}
                                {/* An instance admin's, of a member's data:
                                    not theirs. */}
                                {e.user !== me && (
                                    <Badge variant="secondary">
                                        {__('Member’s data')}
                                    </Badge>
                                )}
                            </span>
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {
                                    // @gettext: %s is when the export was asked
                                    __(
                                        'Asked %s',
                                        formatDateTimeLocalized(
                                            e.requested_at,
                                            locale,
                                            DateTime.DATETIME_MED,
                                        ),
                                    )
                                }
                            </span>
                        </div>
                        <ExportState
                            downloading={downloading}
                            export={e}
                            onDownload={(x) => void download(x)}
                        />
                        {exportStatus(e) === 'failed' && askAgain(e)}
                    </li>
                ))}
            </ul>
        );
    }

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-4', 'max-w-3xl', 'w-full')}
            data-slot="exports"
        >
            {/* Alone on its page: its own title, and the way back. */}
            {standalone && (
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    <Link
                        className={cn(
                            'flex',
                            'gap-1',
                            'hover:underline',
                            'items-center',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                        to="/"
                    >
                        <ArrowLeft className={cn('size-4')} />
                        {__('Back')}
                    </Link>
                    <h1
                        className={cn(
                            'font-semibold',
                            'text-xl',
                            'tracking-tight',
                        )}
                    >
                        {__p('navigation-settings', 'My exports')}
                    </h1>
                </div>
            )}
            {body}
        </div>
    );
};

export default Exports;
