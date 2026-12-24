import { Link } from 'react-router';

import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/** How many public channels are read, and how many shown. */
const READ = 100;
const SHOWN = 5;

/**
 * The public channels where the team talks most lately: those with the
 * latest messages first, how many are in them, when it last moved.
 */
export function ActiveChannelsCard() {
    const { __, __n } = useI18N();
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { data } = useAPIQuery(
        () =>
            workspace
                ? api
                      .chatsDirectoryGet(workspace.id, `items=0-${READ - 1}`)
                      .then((r) => ({
                          data: r.data.list
                              .filter(
                                  (c) =>
                                      !!c.last_message_at &&
                                      c.state !== 'archived',
                              )
                              .sort((a, b) =>
                                  (b.last_message_at ?? '').localeCompare(
                                      a.last_message_at ?? '',
                                  ),
                              )
                              .slice(0, SHOWN),
                      }))
                : Promise.resolve({ data: null }),
        [api, workspace],
        '@busypeople/app/pages/workspace/pulse:channels',
    );
    return (
        <Card className={cn('gap-3', 'min-w-0')}>
            <CardHeader>
                <CardTitle className={cn('text-base')}>
                    {__('Active channels')}
                </CardTitle>
                <CardDescription>
                    {__('Public channels, the latest talk first')}
                </CardDescription>
                <CardAction>
                    <Button asChild size="sm" variant="ghost">
                        <Link to="/chats/directory">{__('All channels')}</Link>
                    </Button>
                </CardAction>
            </CardHeader>
            <CardContent>
                {!data ? (
                    <Skeleton className={cn('h-16', 'w-full')} />
                ) : !data.length ? (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('No one has written in a public channel yet.')}
                    </p>
                ) : (
                    <ul className={cn('flex', 'flex-col')}>
                        {data.map((c) => (
                            <li key={c.id}>
                                <Link
                                    className={cn(
                                        '-mx-2',
                                        'flex',
                                        'gap-2',
                                        'hover:bg-accent',
                                        'items-center',
                                        'px-2',
                                        'py-1.5',
                                        'rounded-md',
                                        'text-sm',
                                    )}
                                    to={`/chats/${c.id}`}
                                >
                                    <span
                                        className={cn(
                                            'flex-1',
                                            'min-w-0',
                                            'truncate',
                                        )}
                                    >
                                        #{c.name}
                                        <span
                                            className={cn(
                                                'ml-2',
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                        >
                                            {__n(
                                                '%d member',
                                                '%d members',
                                                c.members_count,
                                                c.members_count,
                                            )}
                                        </span>
                                    </span>
                                    <span
                                        className={cn(
                                            'shrink-0',
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        <RelativeTime
                                            at={c.last_message_at!}
                                            focusable={false}
                                        />
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}
