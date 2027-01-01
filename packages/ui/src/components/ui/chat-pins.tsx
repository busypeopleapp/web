import * as React from 'react';

import type { IChatEvent } from '@busypeople/lib/chats/sync';
import { describeError } from '@busypeople/lib/error/describe';
import { DateTime } from '@busypeople/lib/time/types';
import type { ChatsPinOutput as PinnedMessage } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { ChatActions } from '@busypeople/ui/components/chat-actions';
import { ChatExcerpt } from '@busypeople/ui/components/chat-excerpt';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User } from '@busypeople/ui/components/user';
import { ViaAppBadge } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useDimmed from '@busypeople/ui/hooks/chats/use-dimmed';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { PinOff } from 'lucide-react';

/** A pinned message, in a frame, with what the panel does with it. */
function PinnedFrame({
    children,
    message,
}: React.PropsWithChildren<{ message: PinnedMessage['message'] }>) {
    return (
        <div
            className={cn(
                'border',
                'flex',
                'flex-col',
                'gap-1',
                'p-3',
                'rounded-md',
            )}
            data-dimmed={useDimmed(message.author, message.payload)}
            data-slot="chat-pin"
        >
            {children}
        </div>
    );
}

interface IChatPinsProps {
    /** The user may use the buttons that tell a bot. */
    canAct?: boolean;
    /** The user may unpin them. */
    canUnpin: boolean;
    chatId: string;
    /** Opens a pinned message in the chat; the panel closes. */
    onOpen: (messageId: string) => void;
    onOpenChange: (open: boolean) => void;
    /** Opens the own settings of the integration whose bot wrote one. */
    onSettings?: (integration: string) => Promise<void>;
    open: boolean;
    /** A private chat: each message's text, decrypted. */
    reveal?: (message: PinnedMessage['message']) => { body?: string };
}

/**
 * A chat's pinned messages, latest pinned first, in a side panel: each
 * opens its message in the chat, and may be unpinned.
 */
function ChatPins({
    canAct = false,
    canUnpin: unpinnable,
    chatId,
    onOpen,
    onOpenChange,
    onSettings,
    open,
    reveal,
}: IChatPinsProps) {
    const { __, locale } = useI18N();
    const { chats: api, workspaces: workspacesAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    // A read-only workspace: the pins are listed, none is unpinned.
    const { readOnly } = useWorkspaceState();
    const canUnpin = unpinnable && !readOnly;
    const [pins, setPins] = React.useState<PinnedMessage[] | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const workspaceId = workspace?.id ?? '';
    const logger = React.useMemo(
        () => getLogger('@busypeople/ui/components/ui/chat-pins'),
        [getLogger],
    );

    // Read each time the panel opens: pins change from anywhere.
    React.useEffect(() => {
        if (!open || !workspaceId) return;
        let cancelled = false;
        setPins(null);
        setError(null);
        api.chatsIdPinsGet(workspaceId, chatId)
            .then((res) => {
                if (!cancelled) setPins(res.data.list);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                logger.debug('failed to load the pins', {
                    chat: chatId,
                    ...describeError(err),
                });
                setError(__('The pinned messages could not be loaded.'));
            });
        return () => {
            cancelled = true;
        };
    }, [__, api, chatId, logger, open, workspaceId]);

    // Changed meanwhile (a button used by someone…): shown as it is now.
    const { subscribe } = useRealtime();
    React.useEffect(() => {
        if (!open || !workspaceId) return;
        return subscribe((frame) => {
            if (
                frame.type !== 'chat.event' ||
                frame.workspace !== workspaceId ||
                frame.chat !== chatId
            ) {
                return;
            }
            const event = frame.data as IChatEvent;
            if (event.type !== 'message.updated') return;
            const message = event.data as PinnedMessage['message'];
            setPins(
                (list) =>
                    list?.map((p) =>
                        p.message.id === message.id ? { ...p, message } : p,
                    ) ?? null,
            );
        });
    }, [chatId, open, subscribe, workspaceId]);

    const unpin = (messageId: string) => {
        api.chatsIdMessagesMessageIdPinDelete(workspaceId, chatId, messageId)
            .then(() =>
                setPins((list) =>
                    (list ?? []).filter((p) => p.message.id !== messageId),
                ),
            )
            .catch((err: unknown) => {
                logger.debug('failed to unpin a message', {
                    chat: chatId,
                    messageId,
                    ...describeError(err),
                });
                setError(__('The message could not be unpinned.'));
            });
    };

    const when = (iso: string) =>
        DateTime.fromISO(iso)
            .setLocale(locale?.luxonCode ?? 'en-US')
            .toLocaleString(DateTime.DATETIME_MED) ?? '';

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className={cn('overflow-y-auto', 'sm:max-w-md')}>
                <SheetHeader>
                    <SheetTitle>{__('Pinned messages')}</SheetTitle>
                    <SheetDescription>
                        {__(
                            'Latest pinned first. Open one to see it in the chat.',
                        )}
                    </SheetDescription>
                </SheetHeader>
                <div
                    className={cn('flex', 'flex-col', 'gap-3', 'pb-4', 'px-4')}
                >
                    {error && (
                        <Alert variant="destructive">
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}
                    {!pins && !error && (
                        <Skeleton className={cn('h-24', 'w-full')} />
                    )}
                    {pins?.length === 0 && (
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__('No message is pinned in this chat.')}
                        </p>
                    )}
                    {pins?.map((p) => (
                        <PinnedFrame key={p.message.id} message={p.message}>
                            <div
                                className={cn('flex', 'flex-col', 'gap-1')}
                                data-dim
                            >
                                <div
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'items-baseline',
                                        'text-xs',
                                    )}
                                >
                                    <User
                                        api={workspacesAPI}
                                        className={cn('font-medium')}
                                        id={p.message.author}
                                        workspaceId={workspaceId}
                                    />
                                    <ViaAppBadge
                                        className={cn('self-center')}
                                        via={p.message.via_app}
                                    />
                                    <time
                                        className={cn('text-muted-foreground')}
                                        dateTime={p.message.created_at}
                                    >
                                        {when(p.message.created_at)}
                                    </time>
                                </div>
                                <p
                                    className={cn(
                                        'line-clamp-4',
                                        'text-sm',
                                        'whitespace-pre-wrap',
                                    )}
                                >
                                    <ChatExcerpt
                                        body={
                                            (reveal
                                                ? reveal(p.message).body
                                                : p.message.body) ?? ''
                                        }
                                    />
                                </p>
                                <ChatActions
                                    author={p.message.author}
                                    canAct={canAct && !readOnly}
                                    chatId={chatId}
                                    messageId={p.message.id}
                                    payload={p.message.payload}
                                    onNavigate={() => onOpenChange(false)}
                                    onSettings={onSettings}
                                />
                            </div>
                            <div
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'items-center',
                                    'justify-end',
                                )}
                            >
                                {canUnpin && (
                                    <Button
                                        size="xs"
                                        variant="ghost"
                                        onClick={() => unpin(p.message.id)}
                                    >
                                        <PinOff />
                                        {__('Unpin')}
                                    </Button>
                                )}
                                <Button
                                    size="xs"
                                    variant="outline"
                                    onClick={() => {
                                        onOpen(p.message.id);
                                        onOpenChange(false);
                                    }}
                                >
                                    {__('Open')}
                                </Button>
                            </div>
                        </PinnedFrame>
                    ))}
                </div>
            </SheetContent>
        </Sheet>
    );
}

export { ChatPins };
