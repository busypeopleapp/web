import { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { chatIcon } from '@busypeople/app/pages/workspace/chats/chat-name';
import { ChatsGate } from '@busypeople/app/pages/workspace/chats/gate';
import { isDefaultChannel } from '@busypeople/lib/chats/list';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { Input } from '@busypeople/ui/components/input';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Home, MessageCircle } from 'lucide-react';

const PAGE_SIZE = 30;

/** The workspace's public channels, to find and join them. */
const ChatsDirectory = () => {
    const { __, __n, __p } = useI18N();
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { upsert } = useChats();
    const { getLogger } = useLogger();
    const navigate = useNavigate();
    const [search, setSearch] = useState('');
    const [error, setError] = useState<string | null>(null);
    // A read-only workspace: channels are browsed (and previewed), not
    // joined.
    const { readOnly } = useWorkspaceState();

    const { done, items, loading, sentinelRef } = useAPIQueryPaginated(
        (range) =>
            api.chatsDirectoryGet(
                workspace?.id ?? '',
                range,
                search || undefined,
            ),
        PAGE_SIZE,
        [api, workspace, search],
        '@busypeople/app/pages/workspace/chats/directory:channels',
    );

    useCompactPage({
        breadcrumb: [
            { href: '/', icon: Home, label: __('Home') },
            {
                href: '/chats',
                icon: MessageCircle,
                label: __p('navigation', 'Chats'),
            },
            { label: __('Browse channels') },
        ],
        description: __('Find the channels of the workspace and join them.'),
        title: __('Browse channels'),
    });

    const join = (id: string) => {
        if (!workspace) return;
        setError(null);
        api.chatsIdJoinPost(workspace.id, id)
            .then((res) => {
                const chat = res.data as Chat;
                // A chat the user had hidden: its page shows it again.
                if (!chat.membership?.hidden) upsert(chat);
                navigate(`/chats/${id}`);
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/chats:directory',
                ).debug('failed to join a channel', {
                    chat: id,
                    ...describeError(err),
                });
                setError(
                    getServiceError(err)?.message ??
                        __('Failed to join the chat.'),
                );
            });
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-4', 'max-w-3xl')}>
            <Input
                clearable
                placeholder={__('Search by name')}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            {!loading && done && items.length === 0 && (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {search
                        ? __('No channel matches your search.')
                        : __('No channels yet.')}
                </p>
            )}
            <ul className={cn('divide-y', 'flex', 'flex-col')}>
                {/* The default channel first, whatever the order. */}
                {[...items]
                    .sort(
                        (a, b) =>
                            Number(isDefaultChannel(b)) -
                            Number(isDefaultChannel(a)),
                    )
                    .map((channel) => {
                        const Icon = chatIcon(channel);
                        return (
                            <li
                                className={cn(
                                    'flex',
                                    'gap-3',
                                    'items-start',
                                    'py-3',
                                )}
                                key={channel.id}
                            >
                                <Icon
                                    className={cn(
                                        'mt-0.5',
                                        'shrink-0',
                                        'size-4',
                                        'text-muted-foreground',
                                    )}
                                />
                                <div
                                    className={cn(
                                        'flex',
                                        'flex-1',
                                        'flex-col',
                                        'gap-0.5',
                                        'min-w-0',
                                    )}
                                >
                                    <Link
                                        className={cn(
                                            'font-medium',
                                            'hover:underline',
                                            'truncate',
                                        )}
                                        to={`/chats/${channel.id}`}
                                    >
                                        {channel.name}
                                    </Link>
                                    {channel.description && (
                                        <p
                                            className={cn(
                                                'line-clamp-2',
                                                'text-muted-foreground',
                                                'text-sm',
                                            )}
                                        >
                                            {channel.description}
                                        </p>
                                    )}
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {__n(
                                            '%d member',
                                            '%d members',
                                            channel.members_count,
                                            channel.members_count,
                                        )}
                                    </span>
                                </div>
                                {channel.is_member ? (
                                    <Badge variant="secondary">
                                        {__('Joined')}
                                    </Badge>
                                ) : (
                                    !readOnly && (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => join(channel.id)}
                                        >
                                            {__('Join')}
                                        </Button>
                                    )
                                )}
                            </li>
                        );
                    })}
            </ul>
            {!done && (
                <div aria-hidden className={cn('h-4')} ref={sentinelRef} />
            )}
        </div>
    );
};

/** The page, unless chats are off in this workspace. */
const GatedChatsDirectory = () => (
    <ChatsGate>
        <ChatsDirectory />
    </ChatsGate>
);

export default GatedChatsDirectory;
