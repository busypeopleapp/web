import { Link } from 'react-router';

import { ExportState } from '@busypeople/app/pages/common/exports/status';
import { useDownloadExport } from '@busypeople/app/pages/common/exports/use-download-export';
import { useExports } from '@busypeople/app/pages/common/exports/use-exports';
import { useRequestExport } from '@busypeople/app/pages/common/exports/use-request-export';
import { PreferencesSection } from '@busypeople/app/pages/common/preferences/section';
import { latestOwnExport } from '@busypeople/lib/exports/exports';
import { Button } from '@busypeople/ui/components/button';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { FolderDown } from 'lucide-react';

/**
 * Exporting the user's data from the open workspace: what the archive
 * holds, the button asking for it, and where their latest export of this
 * workspace is. Every member has it, whatever the workspace's state.
 */
export function ExportMyDataSection({ id }: { id: string }) {
    const { __, __p } = useI18N();
    const { user } = useAuth();
    const { workspace } = useWorkspace();
    const { exports, reload } = useExports();
    const { request, requesting } = useRequestExport(reload);
    const { download, downloading } = useDownloadExport();
    const latest =
        workspace && user
            ? latestOwnExport(exports, workspace.id, user.id)
            : undefined;

    return (
        <PreferencesSection
            description={__(
                'Download an archive of your data in this workspace: your profile, groups and projects, your messages (except in end-to-end encrypted chats, whose messages are only on your devices), your comments, the pages you own or created (as web pages), the tasks you created or are assigned, your calendar events, your activity, notifications and preferences, and the files you uploaded. Other people’s content is not included.',
            )}
            id={id}
            title={__('Export my data')}
        >
            <div
                className={cn(
                    'border',
                    'flex',
                    'flex-wrap',
                    'gap-3',
                    'items-center',
                    'p-4',
                    'rounded-lg',
                )}
                data-slot="export-my-data"
            >
                <Button
                    disabled={requesting}
                    variant="outline"
                    onClick={() => void request()}
                >
                    <FolderDown className={cn('size-4')} />
                    {__('Export my data')}
                </Button>
                {latest && (
                    <ExportState
                        downloading={downloading}
                        export={latest}
                        onDownload={(e) => void download(e)}
                    />
                )}
                <Link
                    className={cn(
                        'hover:underline',
                        'ml-auto',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                    to="/exports"
                >
                    {__p('navigation-settings', 'My exports')}
                </Link>
            </div>
        </PreferencesSection>
    );
}
