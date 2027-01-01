import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { DateTime } from '@busypeople/lib/time/types';
import type { ChatsMessageHistoryOutput } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { ChatActions } from '@busypeople/ui/components/chat-actions';
import {
    type ChatMention,
    ChatMarkdown,
} from '@busypeople/ui/components/chat-markdown';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useDimmed from '@busypeople/ui/hooks/chats/use-dimmed';
import useShortcodeEmoji from '@busypeople/ui/hooks/emoji/use-shortcode';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberDisplayName,
    useMember,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/** A version of the message: dimmed if it was then. */
function Version({
    author,
    children,
    payload,
}: React.PropsWithChildren<{
    author: null | string | undefined;
    payload: unknown;
}>) {
    return (
        <li data-dimmed={useDimmed(author, payload)}>
            <div className={cn('flex', 'flex-col', 'gap-1')} data-dim>
                {children}
            </div>
        </li>
    );
}

interface IChatEditHistoryProps {
    chatId: string;
    /** The message whose versions to show; `null` closes the dialog. */
    messageId: string | null;
    onClose: () => void;
    /**
     * A private chat: an earlier version's text, decrypted with its
     * epoch's keys (by the message's author); `null` when this device
     * can't open it.
     */
    reveal?: (
        version: {
            ciphertext?: string;
            epoch?: null | number;
            generation?: null | number;
        },
        author: null | string,
    ) => null | string;
}

/** A mention in an old version: `@name`, plain. */
function HistoryMention({ id }: { id: string }) {
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { member } = useMember(api, workspace?.id ?? '', id);
    const memberDisplayName = useMemberDisplayName();
    return (
        <span className={cn('font-medium')}>
            @{member ? memberDisplayName(member) : '…'}
        </span>
    );
}

function historyMention(m: ChatMention): React.ReactNode {
    return 'id' in m ? <HistoryMention id={m.id} /> : `@${m.everyone}`;
}

/**
 * The versions of a message, latest first: who changed it and when, with
 * its text and its buttons then.
 */
function ChatEditHistory({
    chatId,
    messageId,
    onClose,
    reveal,
}: IChatEditHistoryProps) {
    const { __, locale } = useI18N();
    const emoji = useShortcodeEmoji();
    const { chats: api, workspaces: workspacesAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [history, setHistory] =
        React.useState<ChatsMessageHistoryOutput | null>(null);
    const [error, setError] = React.useState(false);
    const workspaceId = workspace?.id ?? '';

    React.useEffect(() => {
        setHistory(null);
        setError(false);
        if (!messageId || !workspaceId) return;
        let cancelled = false;
        api.chatsIdMessagesMessageIdEditsGet(workspaceId, chatId, messageId)
            .then((res) => {
                if (!cancelled) setHistory(res.data);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/ui/components/ui/chat-edit-history',
                ).debug('failed to load an edit history', {
                    messageId,
                    ...describeError(err),
                });
                setError(true);
            });
        return () => {
            cancelled = true;
        };
    }, [api, chatId, getLogger, messageId, workspaceId]);

    const when = (iso: string) =>
        DateTime.fromISO(iso)
            .setLocale(locale?.luxonCode ?? 'en-US')
            .toLocaleString(DateTime.DATETIME_MED) ?? '';
    // Each version's text: as written, or decrypted (null: can't be).
    const textOf = (edit: {
        body?: string;
        ciphertext?: string;
        epoch?: null | number;
        generation?: null | number;
    }) =>
        edit.ciphertext && reveal
            ? reveal(edit, history?.message.author ?? null)
            : (edit.body ?? null);
    const edits = [...(history?.edits ?? [])].sort(
        (a, b) => b.version - a.version,
    );

    return (
        <Dialog
            open={messageId !== null}
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
        >
            <DialogContent className={cn('max-h-[80dvh]', 'overflow-y-auto')}>
                <DialogHeader>
                    <DialogTitle>{__('Edit history')}</DialogTitle>
                    <DialogDescription>
                        {__('Earlier versions of the message, latest first.')}
                    </DialogDescription>
                </DialogHeader>
                {error && (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {__('The edit history could not be loaded.')}
                        </AlertDescription>
                    </Alert>
                )}
                {!history && !error && (
                    <Skeleton className={cn('h-24', 'w-full')} />
                )}
                {history && (
                    <ol className={cn('flex', 'flex-col', 'gap-4')}>
                        {edits.map((edit) => (
                            <Version
                                author={history.message.author}
                                key={edit.version}
                                payload={edit.payload}
                            >
                                <div
                                    className={cn(
                                        'flex',
                                        'flex-wrap',
                                        'gap-1',
                                        'items-baseline',
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    <User
                                        api={workspacesAPI}
                                        className={cn('font-medium')}
                                        id={edit.edited_by}
                                        workspaceId={workspaceId}
                                    />
                                    <time dateTime={edit.edited_at}>
                                        {when(edit.edited_at)}
                                    </time>
                                </div>
                                {textOf(edit) ? (
                                    <ChatMarkdown
                                        body={textOf(edit)!}
                                        className={cn(
                                            'bg-muted/50',
                                            'p-2',
                                            'rounded-md',
                                        )}
                                        emoji={emoji}
                                        mention={historyMention}
                                    />
                                ) : (
                                    <p
                                        className={cn(
                                            'italic',
                                            'text-muted-foreground',
                                            'text-sm',
                                        )}
                                    >
                                        {__(
                                            'Earlier version (cannot be decrypted)',
                                        )}
                                    </p>
                                )}
                                <ChatActions
                                    author={history.message.author}
                                    chatId={chatId}
                                    messageId={history.message.id}
                                    past
                                    payload={edit.payload}
                                />
                            </Version>
                        ))}
                    </ol>
                )}
            </DialogContent>
        </Dialog>
    );
}

export { ChatEditHistory };
