import * as React from 'react';
import { Link } from 'react-router';

import { chatIcon } from '@busypeople/app/pages/workspace/chats/chat-name';
import { isDefaultChannel } from '@busypeople/lib/chats/list';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import {
    type ChatsChatOutput as Chat,
    ChatsDirectoryGetOrderEnum,
} from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { toast } from 'sonner';

/** How many crowded public channels are shown beside the default one. */
const CROWDED = 4;

/**
 * For a newcomer: where the team talks. The workspace's default channel,
 * then the public channels with the most members, each to open, or to
 * join from here.
 */
export function StayInTouchCard() {
    const { __, __n } = useI18N();
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { upsert } = useChats();
    const { getLogger } = useLogger();
    const [round, setRound] = React.useState(0);
    const [joining, setJoining] = React.useState<null | string>(null);
    const { data } = useAPIQuery(
        () =>
            workspace
                ? api
                      .chatsDirectoryGet(
                          workspace.id,
                          // Enough to find the default channel beside them.
                          `items=0-${CROWDED * 2}`,
                          undefined,
                          ChatsDirectoryGetOrderEnum.Members,
                      )
                      .then((r) => {
                          const open = r.data.list.filter(
                              (c) => c.state !== 'archived',
                          );
                          const main = open.find(isDefaultChannel);
                          const crowded = open
                              .filter((c) => c !== main)
                              .slice(0, CROWDED);
                          return {
                              data: main ? [main, ...crowded] : crowded,
                          };
                      })
                : Promise.resolve({ data: null }),
        [api, /* effect dep */ round, workspace],
        '@busypeople/app/pages/workspace/home:stay-in-touch',
    );

    // Joined here: the user stays on Home, the row says it.
    const join = (id: string) => {
        if (!workspace) return;
        setJoining(id);
        api.chatsIdJoinPost(workspace.id, id)
            .then((res) => {
                const chat = res.data as Chat;
                if (!chat.membership?.hidden) upsert(chat);
                setRound((r) => r + 1);
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/home:stay-in-touch',
                ).debug('failed to join a channel', {
                    chat: id,
                    ...describeError(err),
                });
                toast.error(
                    getServiceError(err)?.message ??
                        __('Failed to join the chat.'),
                );
            })
            .finally(() => setJoining(null));
    };

    return (
        <Card className={cn('gap-3', 'min-w-0')}>
            <CardHeader>
                <CardTitle className={cn('text-base')}>
                    {__('Stay in touch')}
                </CardTitle>
                <CardDescription>
                    {__(
                        'This is how the team talks: channels by topic, open to everyone, and direct messages for one person. Everyone is in the first one.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-3')}>
                {!data ? (
                    <Skeleton className={cn('h-16', 'w-full')} />
                ) : !data.length ? (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('No public channel yet.')}
                    </p>
                ) : (
                    <ul className={cn('flex', 'flex-col')}>
                        {data.map((c) => {
                            const Icon = chatIcon(c);
                            return (
                                <li
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'items-center',
                                    )}
                                    key={c.id}
                                >
                                    <Link
                                        className={cn(
                                            '-mx-2',
                                            'flex',
                                            'flex-1',
                                            'gap-2',
                                            'hover:bg-accent',
                                            'items-center',
                                            'min-w-0',
                                            'px-2',
                                            'py-1.5',
                                            'rounded-md',
                                            'text-sm',
                                        )}
                                        to={`/chats/${c.id}`}
                                    >
                                        <Icon
                                            aria-hidden
                                            className={cn(
                                                'shrink-0',
                                                'size-4',
                                                'text-muted-foreground',
                                            )}
                                        />
                                        <span
                                            className={cn(
                                                'flex-1',
                                                'min-w-0',
                                                'truncate',
                                            )}
                                        >
                                            {c.name}
                                        </span>
                                        <span
                                            className={cn(
                                                'shrink-0',
                                                'tabular-nums',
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
                                    </Link>
                                    {c.is_member ? (
                                        <span
                                            className={cn(
                                                // As wide as the button: the
                                                // column stays aligned.
                                                'min-w-24',
                                                'shrink-0',
                                                'text-center',
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                        >
                                            {__('Joined')}
                                        </span>
                                    ) : (
                                        <Button
                                            className={cn(
                                                'min-w-24',
                                                'shrink-0',
                                            )}
                                            disabled={joining === c.id}
                                            size="sm"
                                            variant="outline"
                                            onClick={() => join(c.id)}
                                        >
                                            {__('Join')}
                                        </Button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
                <Button
                    asChild
                    className={cn('self-start')}
                    size="sm"
                    variant="ghost"
                >
                    <Link to="/chats/directory">{__('All channels')}</Link>
                </Button>
            </CardContent>
        </Card>
    );
}
