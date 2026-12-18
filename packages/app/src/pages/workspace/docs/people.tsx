import { Button } from '@busypeople/ui/components/button';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import { User, UserAvatar } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { X } from 'lucide-react';
import { DateTime } from 'luxon';

/**
 * Who a page is about, in its details: who created it and when, and who
 * follows it (the user can stop following from there).
 */
export function PagePeople({
    createdAt,
    createdBy,
    followers,
    onUnfollow,
}: {
    createdAt: string;
    /** Null: someone no longer in the workspace. */
    createdBy?: null | string;
    followers: string[];
    /** None: the user can't stop following here (a read-only workspace). */
    onUnfollow?: () => void;
}) {
    const { __, __p, locale } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const workspaceId = workspace?.id ?? '';
    const created = DateTime.fromISO(createdAt)
        .setLocale(locale?.luxonCode ?? 'en-US')
        .toLocaleString(DateTime.DATETIME_MED);

    return (
        <section
            aria-label={__('People')}
            className={cn('flex', 'flex-col', 'gap-3')}
            data-slot="docs-people"
        >
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <h3 className={cn('text-muted-foreground', 'text-sm')}>
                    {__p('page', 'Created by')}
                </h3>
                {/* A block: the avatar may be one while it loads. */}
                <div
                    className={cn('flex', 'gap-2', 'items-center', 'text-sm')}
                    data-slot="docs-creator"
                >
                    {/* No creator: a former member. */}
                    <UserAvatar
                        api={api}
                        id={createdBy}
                        size="sm"
                        workspaceId={workspaceId}
                    />
                    <span className={cn('min-w-0', 'truncate')}>
                        <User
                            api={api}
                            id={createdBy}
                            workspaceId={workspaceId}
                        />
                    </span>
                    <time
                        className={cn(
                            'ml-auto',
                            'shrink-0',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                        dateTime={createdAt}
                    >
                        {created}
                    </time>
                </div>
            </div>
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <h3 className={cn('text-muted-foreground', 'text-sm')}>
                    {__('Followers')}
                </h3>
                {followers.length === 0 ? (
                    <p className={cn('text-muted-foreground', 'text-xs')}>
                        {__('Nobody follows this page yet.')}
                    </p>
                ) : (
                    <ul className={cn('flex', 'flex-col', 'gap-1')}>
                        {followers.map((id) => (
                            <li
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'items-center',
                                    'text-sm',
                                )}
                                key={id}
                            >
                                <UserAvatar
                                    api={api}
                                    id={id}
                                    size="sm"
                                    workspaceId={workspaceId}
                                />
                                <span
                                    className={cn(
                                        'flex-1',
                                        'min-w-0',
                                        'truncate',
                                    )}
                                >
                                    <User
                                        api={api}
                                        id={id}
                                        workspaceId={workspaceId}
                                    />
                                </span>
                                {id === user?.id && onUnfollow && (
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                aria-label={__(
                                                    'Stop following this page',
                                                )}
                                                className={cn('size-6')}
                                                size="icon"
                                                variant="ghost"
                                                onClick={onUnfollow}
                                            >
                                                <X className={cn('size-3.5')} />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                            {__('Stop following this page')}
                                        </TooltipContent>
                                    </Tooltip>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </section>
    );
}
