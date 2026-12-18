import { useState } from 'react';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { AddEmojiDialog } from '@busypeople/app/pages/workspace/emoji/add-dialog';
import type { ICustomEmoji } from '@busypeople/lib/emoji/custom';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { DATE_MED, formatDateTimeLocalized } from '@busypeople/lib/time/format';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Button } from '@busypeople/ui/components/button';
import { Emoji } from '@busypeople/ui/components/emoji';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useCustomEmoji from '@busypeople/ui/hooks/emoji/use-custom';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Plus, SmilePlus, Trash2 } from 'lucide-react';

/**
 * The workspace's custom emoji, for every member: each one's image,
 * shortcode, who added it and when. Admins add them and delete any; members
 * too, their own, while the workspace lets them.
 */
const WorkspaceEmoji = () => {
    const { __, locale } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const { readOnly } = useWorkspaceState();
    const { customEmojiMembers } = useWorkspaceSettings();
    // The server's rule: an admin by membership.
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const { apply, custom, list } = useCustomEmoji();
    const [adding, setAdding] = useState(false);
    const [deleting, setDeleting] = useState<ICustomEmoji | null>(null);
    const [error, setError] = useState<null | string>(null);
    const workspaceId = workspace?.id ?? '';

    const canAdd = !readOnly && (isAdmin || customEmojiMembers);
    const canDelete = (e: ICustomEmoji) =>
        !readOnly &&
        (isAdmin || (customEmojiMembers && !!user && e.created_by === user.id));

    useCompactPage({
        actions: canAdd
            ? [
                  {
                      icon: Plus,
                      label: __('Add an emoji'),
                      onClick: () => setAdding(true),
                  },
              ]
            : [],
        description: __(
            'The workspace’s own emoji, typed between colons in messages.',
        ),
        title: __('Custom emoji'),
    });

    const remove = (e: ICustomEmoji) => {
        setDeleting(null);
        api.workspacesEmojiShortcodeDelete(workspaceId, e.shortcode)
            .then(() => apply({ action: 'deleted', shortcode: e.shortcode }))
            .catch((err: unknown) => {
                getLogger('@busypeople/app/pages/workspace/emoji:delete').debug(
                    'could not delete an emoji',
                    describeError(err),
                );
                const status = (err as { response?: { status?: number } })
                    .response?.status;
                if (status === 404) {
                    // Gone already.
                    apply({ action: 'deleted', shortcode: e.shortcode });
                    return;
                }
                setError(
                    status === 403
                        ? __('You aren’t allowed to delete this emoji.')
                        : (getServiceError(err)?.message ??
                              __('The emoji could not be deleted.')),
                );
            });
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-6')}>
            {!list ? (
                <div
                    className={cn(
                        'gap-3',
                        'grid',
                        'grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]',
                    )}
                >
                    {[0, 1, 2].map((i) => (
                        <Skeleton className={cn('h-20')} key={i} />
                    ))}
                </div>
            ) : list.length === 0 ? (
                <div
                    className={cn(
                        'border',
                        'border-dashed',
                        'flex',
                        'flex-col',
                        'gap-3',
                        'items-center',
                        'p-10',
                        'rounded-lg',
                        'text-center',
                    )}
                >
                    <SmilePlus
                        aria-hidden
                        className={cn('size-8', 'text-muted-foreground')}
                    />
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {canAdd
                            ? __(
                                  'No custom emoji yet. Add the first one: it can be used in messages right away.',
                              )
                            : __('No custom emoji yet.')}
                    </p>
                    {canAdd && (
                        <Button onClick={() => setAdding(true)}>
                            <Plus />
                            {__('Add an emoji')}
                        </Button>
                    )}
                </div>
            ) : (
                <ul
                    aria-label={__('Custom emoji')}
                    className={cn(
                        'gap-3',
                        'grid',
                        'grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]',
                    )}
                >
                    {list.map((e, i) => (
                        <li
                            className={cn(
                                'border',
                                'flex',
                                'gap-3',
                                'items-center',
                                'p-3',
                                'rounded-lg',
                            )}
                            key={e.shortcode}
                        >
                            {custom[i] && (
                                <Emoji
                                    className={cn('shrink-0', 'size-10')}
                                    emoji={custom[i]}
                                />
                            )}
                            <div
                                className={cn(
                                    'flex',
                                    'flex-1',
                                    'flex-col',
                                    'min-w-0',
                                )}
                            >
                                <span
                                    className={cn(
                                        'font-medium',
                                        'font-mono',
                                        'text-sm',
                                        'truncate',
                                    )}
                                >
                                    :{e.shortcode}:
                                </span>
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                        'truncate',
                                    )}
                                >
                                    <User
                                        api={api}
                                        id={e.created_by}
                                        workspaceId={workspaceId}
                                    />
                                    {' · '}
                                    {formatDateTimeLocalized(
                                        e.created_at,
                                        locale,
                                        DATE_MED,
                                    )}
                                </span>
                            </div>
                            {canDelete(e) && (
                                <Button
                                    aria-label={__('Delete :%s:', e.shortcode)}
                                    size="icon-sm"
                                    title={__('Delete')}
                                    variant="ghost"
                                    onClick={() => setDeleting(e)}
                                >
                                    <Trash2 />
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            <AddEmojiDialog open={adding} onOpenChange={setAdding} />
            <AlertDialog
                open={!!deleting}
                onOpenChange={(open) => !open && setDeleting(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Delete :%s:?', deleting?.shortcode ?? '')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__(
                                'Its reactions are removed, and messages show :%s: as text. This shortcode can never be used again.',
                                deleting?.shortcode ?? '',
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            className={cn('bg-destructive', 'text-white')}
                            onClick={() => deleting && remove(deleting)}
                        >
                            {__('Delete')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <AlertDialog
                open={!!error}
                onOpenChange={(open) => !open && setError(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('The emoji could not be deleted.')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>{error}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogAction>{__('OK')}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default WorkspaceEmoji;
