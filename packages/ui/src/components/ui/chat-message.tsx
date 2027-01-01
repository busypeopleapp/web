import * as React from 'react';

import { callPayload } from '@busypeople/lib/chats/calls';
import {
    decodeMentions,
    type IMessagePermissions,
    mentionedIds,
} from '@busypeople/lib/chats/messages';
import type { IPendingMessage } from '@busypeople/lib/chats/timeline';
import { reactionValue } from '@busypeople/lib/emoji/custom';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { DateTime } from '@busypeople/lib/time/types';
import type { ChatsMessageOutput as Message } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { ChatActions } from '@busypeople/ui/components/chat-actions';
import {
    ChatAttachments,
    ChatVoiceMessage,
} from '@busypeople/ui/components/chat-attachments';
import { ChatCallMessage } from '@busypeople/ui/components/chat-call';
import { ChatComposer } from '@busypeople/ui/components/chat-composer';
import { ChatExcerpt } from '@busypeople/ui/components/chat-excerpt';
import {
    type ChatMention,
    ChatMarkdown,
} from '@busypeople/ui/components/chat-markdown';
import { ChatPoll } from '@busypeople/ui/components/chat-poll';
import { EmojiPicker } from '@busypeople/ui/components/emoji-picker';
import { Reactions } from '@busypeople/ui/components/reactions';
import {
    User,
    UserAvatar,
    UserHoverCard,
} from '@busypeople/ui/components/user';
import { ViaAppBadge } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useDimmed from '@busypeople/ui/hooks/chats/use-dimmed';
import useShortcodeEmoji from '@busypeople/ui/hooks/emoji/use-shortcode';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMember,
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import { useReactionFailureMessage } from '@busypeople/ui/hooks/reactions/use-failure';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import {
    BellOff,
    BellPlus,
    MessagesSquare,
    Paperclip,
    Pencil,
    Pin,
    PinOff,
    Quote,
    RotateCw,
    SmilePlus,
    Trash2,
    X,
} from 'lucide-react';

/** Reactions one click away in a message's actions. */
const QUICK_REACTIONS = ['👍', '❤️', '😂'];

/**
 * By id, a member's name ("…" while loading, "Former member" once their
 * data is erased).
 */
function useNames(ids: string[]): (id: string) => string {
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const members = useMembers(api, workspace?.id, ids);
    const memberName = useMemberName();
    return React.useCallback(
        (id: string) => memberName(members[id]),
        [memberName, members],
    );
}

/** A time of day in the user's locale. */
function useTime(): (iso: string) => string {
    const { locale } = useI18N();
    return React.useCallback(
        (iso: string) =>
            DateTime.fromISO(iso)
                .setLocale(locale?.luxonCode ?? 'en-US')
                .toLocaleString(DateTime.TIME_SIMPLE) ?? '',
        [locale],
    );
}

interface IMentionChipProps {
    /** The user's id: their own mentions stand out. */
    me: string;
    mention: ChatMention;
    name: (id: string) => string;
}

/** A mention in a message: `@name`, highlighted when it's the user. */
function MentionChip({ me, mention, name }: IMentionChipProps) {
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const label =
        'id' in mention ? `@${name(mention.id)}` : `@${mention.everyone}`;
    const mine = !('id' in mention) || mention.id === me;
    const chip = (
        <span
            className={cn(
                'font-medium',
                'px-0.5',
                'rounded-sm',
                // Someone's: their card opens on hover.
                'id' in mention && 'cursor-pointer',
                mine && 'bg-amber-500/20',
                mine && 'text-amber-700',
                mine && 'dark:text-amber-300',
                !mine && 'bg-primary/10',
                !mine && 'text-primary',
            )}
            data-slot="chat-mention"
        >
            {label}
        </span>
    );
    // Someone's: their details on hover, as on an author's name.
    return 'id' in mention ? (
        <UserHoverCard
            api={api}
            id={mention.id}
            workspaceId={workspace?.id ?? ''}
        >
            {chip}
        </UserHoverCard>
    ) : (
        chip
    );
}

/**
 * A system message (someone joined, the chat was renamed…), in a sentence
 * of the user's language.
 */
function ChatSystemMessage({ message }: { message: Message }) {
    const { __, __n, locale } = useI18N();
    const payload = (message.payload ?? {}) as {
        by?: string;
        event?: string;
        name?: string;
        users?: string[];
    };
    const users = payload.users ?? [];
    const name = useNames([...users, ...(payload.by ? [payload.by] : [])]);
    const people = new Intl.ListFormat(locale?.code?.replace('_', '-'), {
        type: 'conjunction',
    }).format(users.map(name));
    const by = payload.by ? name(payload.by) : '';

    let text: string;
    switch (payload.event) {
        case 'members_added':
            text = by
                ? __('%1$s added %2$s.', by, people)
                : __n('%s joined.', '%s joined.', users.length, people);
            break;
        case 'member_joined':
            text = __n('%s joined.', '%s joined.', users.length, people);
            break;
        case 'member_left':
            text = __n('%s left.', '%s left.', users.length, people);
            break;
        case 'member_removed':
            text = by
                ? __('%1$s removed %2$s.', by, people)
                : __n(
                      '%s was removed.',
                      '%s were removed.',
                      users.length,
                      people,
                  );
            break;
        case 'chat_renamed':
            text = by
                ? __('%1$s renamed the chat to “%2$s”.', by, payload.name ?? '')
                : __('The chat was renamed to “%s”.', payload.name ?? '');
            break;
        case 'chat_archived':
            text = by
                ? __('%s archived the chat.', by)
                : __('The chat was archived.');
            break;
        case 'chat_unarchived':
            text = by
                ? __('%s unarchived the chat.', by)
                : __('The chat was unarchived.');
            break;
        case 'topic_closed':
            text = __('The task was completed: this topic is closed.');
            break;
        case 'topic_reopened':
            text = __('The task was reopened: this topic is open again.');
            break;
        case 'message_pinned':
            text = by
                ? __('%s pinned a message.', by)
                : __('A message was pinned.');
            break;
        case 'poll_closed':
            text = by ? __('%s closed a poll.', by) : __('A poll closed.');
            break;
        case 'security_key_changed':
            text = __('The security key of %s changed.', people);
            break;
        case 'device_added':
            text = __('%s added a device.', people);
            break;
        case 'device_removed':
            text = __('%s removed a device.', people);
            break;
        case 'encryption_restarted':
            // Nobody was left to add devices: a new group, started by
            // whoever was made active (none after someone left).
            text = users.length
                ? __('Encryption restarted by %s.', people)
                : __('Encryption restarted.');
            break;
        case 'account_restored':
            text = __('%s restored their account.', people);
            break;
        default:
            text = __('The chat changed.');
    }

    return (
        <div
            className={cn(
                'px-4',
                'py-1',
                'text-center',
                'text-muted-foreground',
                'text-xs',
            )}
            data-slot="chat-system-message"
        >
            {text}
        </div>
    );
}

/**
 * "(edited)", under a message someone changed. Not under a bot's: changing
 * its messages is how it works. Nothing until the author is known.
 */
function EditedMark({
    author,
    onHistory,
}: {
    author: null | string | undefined;
    /** Shows the edit history; absent, the user may not see it. */
    onHistory?: () => void;
}) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { error, former, member } = useMember(
        api,
        workspace?.id ?? '',
        author,
    );
    if (member ? member.kind === 'bot' : !error && !former) return null;
    return (
        <button
            className={cn(
                'self-start',
                'text-muted-foreground',
                'text-xs',
                onHistory && ['cursor-pointer', 'hover:underline'],
            )}
            disabled={!onHistory}
            title={onHistory && __('See the edit history')}
            type="button"
            onClick={onHistory}
        >
            {__('(edited)')}
        </button>
    );
}

interface IChatMessageProps {
    /** What the user may do with it. */
    can: IMessagePermissions;
    /**
     * Reacts with the workspace's custom emoji too (not in a private chat:
     * its reactions are encrypted, the server can't check them).
     */
    customReactions?: boolean;
    /** Editing it inline. */
    editing: boolean;
    /** Offers `@channel` and `@here` while editing. */
    everyone: boolean;
    /** The first of a group: shows the author's avatar, name and time. */
    header: boolean;
    /** Opened from a link or a search: stands out for a moment. */
    highlighted?: boolean;
    /** A call message: why its call can't be joined right now. */
    joinCallBlocked?: string;
    /** Longest body accepted, for editing. */
    maxLength: number;
    /** The user's id. */
    me: string;
    message: Message;
    /** Adds an option to its poll; rejects on failure. */
    onAddOption?: (text: string) => Promise<void>;
    /** Closes its poll early; rejects on failure. */
    onClosePoll?: () => Promise<void>;
    /** Deletes it; rejects on failure. */
    onDelete: () => Promise<void>;
    /** Saves a new body; rejects on failure. */
    onEdit: (body: string) => Promise<void>;
    /** Starts or stops editing it. */
    onEditingChange: (editing: boolean) => void;
    /** Shows its edit history. */
    onHistory: () => void;
    /** A call message: joins its call while it goes on. */
    onJoinCall?: () => void;
    /** Opens the message it quotes. */
    onOpenQuote?: () => void;
    /** Pins or unpins it; rejects on failure. */
    onPin?: (pinned: boolean) => Promise<void>;
    /** Quotes it in a new message. */
    onQuote?: () => void;
    /** Adds or removes the user's reaction; rejects on failure. */
    onReact?: (emoji: string, on: boolean) => Promise<void>;
    /** Sets a reminder about it ("Remind me about this"). */
    onRemind?: () => void;
    /** Opens the own settings of the integration whose bot wrote it. */
    onSettings?: (integration: string) => Promise<void>;
    /** Opens its thread (to read or reply). */
    onThread?: () => void;
    /** Removes the user's reminder about it, when it has one. */
    onUnremind?: () => void;
    /** Votes in its poll (none: takes the votes back); rejects on failure. */
    onVote?: (options: number[]) => Promise<void>;
    /**
     * The message it quotes: `null` when not loaded, absent when it quotes
     * none.
     */
    quoted?: Message | null;
}

/** The message a message quotes, above its text; opens it. */
function QuotedMessage({
    message,
    onOpen,
}: {
    message: Message | null;
    onOpen?: () => void;
}) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    let text: React.ReactNode;
    if (!message) text = __('Quoted message');
    else if (message.deleted_at) text = __('Message deleted');
    else if (message.body) text = <ChatExcerpt body={message.body} />;
    return (
        <button
            className={cn(
                'border-l-2',
                'border-muted-foreground/40',
                'cursor-pointer',
                'flex',
                'flex-col',
                'hover:border-primary',
                'max-w-full',
                'my-0.5',
                'pl-2',
                'text-left',
                'text-xs',
            )}
            data-slot="chat-quote"
            title={__('Open the quoted message')}
            type="button"
            onClick={onOpen}
        >
            {/* No author: a former member's. */}
            {message && (
                <User
                    api={api}
                    className={cn('font-medium')}
                    id={message.author}
                    workspaceId={workspace?.id ?? ''}
                />
            )}
            <span
                className={cn(
                    'line-clamp-2',
                    'text-muted-foreground',
                    'whitespace-pre-wrap',
                )}
            >
                {text}
            </span>
        </button>
    );
}

/**
 * A message of the timeline: its author and time at the start of a group,
 * its text with mentions, "(edited)", and on hover the actions the user
 * may take. A deleted message shows as such; a system message as a
 * sentence.
 */
function ChatMessage({
    can: allowed,
    customReactions = false,
    editing,
    everyone,
    header,
    highlighted,
    joinCallBlocked,
    maxLength,
    me,
    message,
    onAddOption,
    onClosePoll,
    onDelete,
    onEdit,
    onEditingChange,
    onHistory,
    onJoinCall,
    onOpenQuote,
    onPin,
    onQuote,
    onReact,
    onRemind: remind,
    onSettings,
    onThread,
    onUnremind: unremind,
    onVote,
    quoted,
}: IChatMessageProps) {
    const { __, __n } = useI18N();
    // A read-only workspace: read it (its history, its thread), nothing
    // more. Reminders are writes too.
    const { readOnly } = useWorkspaceState();
    const can: IMessagePermissions = readOnly
        ? {
              act: false,
              addOption: false,
              closePoll: false,
              delete: false,
              edit: false,
              history: allowed.history,
              pin: false,
              quote: false,
              react: false,
              thread: false,
              vote: false,
          }
        : allowed;
    const onRemind = readOnly ? undefined : remind;
    const onUnremind = readOnly ? undefined : unremind;
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const time = useTime();
    // From the text too: `mentions` may leave some out.
    const call = message.kind === 'call' ? callPayload(message.payload) : null;
    const name = useNames([
        ...(message.mentions ?? []),
        ...mentionedIds(message.body ?? ''),
        // Who ended a call, said on it.
        ...(call?.ended_by ? [call.ended_by] : []),
        ...(call?.bots ?? []),
    ]);
    const reactionFailure = useReactionFailureMessage();
    const dimmed = useDimmed(message.author, message.payload);
    const [error, setError] = React.useState<string | null>(null);

    const mention = React.useCallback(
        (m: ChatMention) => <MentionChip me={me} mention={m} name={name} />,
        [me, name],
    );
    // `:shortcode:` left in the text: its emoji, when known.
    const emoji = useShortcodeEmoji();

    if (message.kind === 'system') {
        return <ChatSystemMessage message={message} />;
    }

    const deleted = !!message.deleted_at;
    // A voice message: one audio file, its length and waveform.
    const voice = (
        message.payload as
            undefined | { voice?: { duration_ms: number; waveform?: number[] } }
    )?.voice;
    const mentionsMe =
        !deleted &&
        message.author !== me &&
        (!!message.mentions?.includes(me) ||
            !!message.mention_channel ||
            !!message.mention_here);

    const fail = (err: unknown, fallback: string) =>
        setError(getServiceError(err)?.message ?? fallback);

    // More than one emoji (422), one too many on the message (409): said
    // as for comments.
    const react = (value: string, on: boolean) =>
        void onReact?.(value, on)
            .then(() => setError(null))
            .catch((err: unknown) => setError(reactionFailure(err)));

    const pin = (pinned: boolean) =>
        void onPin?.(pinned)
            .then(() => setError(null))
            .catch((err: unknown) =>
                fail(
                    err,
                    pinned
                        ? __('The message could not be pinned.')
                        : __('The message could not be unpinned.'),
                ),
            );

    const reactable = can.react && !!onReact;
    const actions =
        (can.thread && !!onThread) ||
        can.edit ||
        can.delete ||
        reactable ||
        (can.quote && !!onQuote) ||
        (can.pin && !!onPin) ||
        !!onRemind ||
        !!onUnremind;

    let content: React.ReactNode;
    if (deleted) {
        content = (
            <p className={cn('italic', 'text-muted-foreground', 'text-sm')}>
                {__('Message deleted')}
            </p>
        );
    } else if (editing) {
        content = (
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <ChatComposer
                    autoFocus
                    everyone={everyone}
                    initial={decodeMentions(message.body ?? '', name)}
                    maxLength={maxLength}
                    placeholder={__('Edit the message')}
                    submitLabel={__('Save')}
                    onCancel={() => onEditingChange(false)}
                    onSubmit={(body) =>
                        onEdit(body)
                            .then(() => {
                                setError(null);
                                onEditingChange(false);
                            })
                            .catch((err: unknown) => {
                                fail(
                                    err,
                                    __('The message could not be saved.'),
                                );
                                throw err;
                            })
                    }
                />
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__('Escape to cancel, Enter to save.')}
                </p>
            </div>
        );
    } else {
        content = (
            <>
                {quoted !== undefined && (
                    <QuotedMessage message={quoted} onOpen={onOpenQuote} />
                )}
                {message.kind === 'encrypted' ? (
                    <p
                        className={cn(
                            'italic',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {__('Encrypted message')}
                    </p>
                ) : message.body ? (
                    <ChatMarkdown
                        body={message.body}
                        emoji={emoji}
                        mention={mention}
                    />
                ) : null}
                {message.kind === 'call' &&
                    (call ? (
                        <ChatCallMessage
                            bots={call.bots?.map(name)}
                            endedBy={
                                call.ended_by ? name(call.ended_by) : undefined
                            }
                            joinBlocked={joinCallBlocked}
                            payload={call}
                            onJoin={onJoinCall}
                        />
                    ) : (
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__('Call')}
                        </p>
                    ))}
                {message.kind === 'poll' && (
                    <ChatPoll
                        canAddOption={can.addOption && !!onAddOption}
                        canClose={can.closePoll && !!onClosePoll}
                        canVote={can.vote && !!onVote}
                        message={message}
                        onAddOption={onAddOption}
                        onClose={() => onClosePoll?.() ?? Promise.resolve()}
                        onVote={(options) =>
                            onVote?.(options) ?? Promise.resolve()
                        }
                    />
                )}
                {(message.files ?? []).length > 0 &&
                    (voice ? (
                        <ChatVoiceMessage
                            file={message.files![0]}
                            voice={voice}
                        />
                    ) : (
                        <ChatAttachments files={message.files!} />
                    ))}
                <ChatActions
                    author={message.author}
                    canAct={can.act}
                    chatId={message.chat}
                    messageId={message.id}
                    payload={message.payload}
                    onSettings={onSettings}
                />
                {message.edited_at && (
                    <EditedMark
                        author={message.author}
                        onHistory={can.history ? onHistory : undefined}
                    />
                )}
                <Reactions
                    canReact={can.react && !!onReact}
                    custom={customReactions}
                    me={me}
                    reactions={message.reactions}
                    onToggle={(e, on) => react(e, on)}
                />
                {(message.thread_replies_count ?? 0) > 0 && onThread && (
                    <button
                        className={cn(
                            'cursor-pointer',
                            'flex',
                            'font-medium',
                            'gap-1',
                            'hover:underline',
                            'items-center',
                            'pt-1',
                            'self-start',
                            'text-primary',
                            'text-xs',
                        )}
                        data-slot="chat-thread-summary"
                        type="button"
                        onClick={onThread}
                    >
                        <MessagesSquare className={cn('size-3.5')} />
                        {__n(
                            '%d reply',
                            '%d replies',
                            message.thread_replies_count ?? 0,
                            message.thread_replies_count ?? 0,
                        )}
                        {(message.unread_replies ?? 0) > 0 && (
                            <span
                                aria-label={__n(
                                    '%d unread reply',
                                    '%d unread replies',
                                    message.unread_replies ?? 0,
                                    message.unread_replies ?? 0,
                                )}
                                className={cn(
                                    'bg-primary',
                                    'rounded-full',
                                    'shrink-0',
                                    'size-2',
                                )}
                                data-slot="chat-thread-unread"
                                role="img"
                                title={__n(
                                    '%d unread reply',
                                    '%d unread replies',
                                    message.unread_replies ?? 0,
                                    message.unread_replies ?? 0,
                                )}
                            />
                        )}
                        {message.thread_last_reply_at && (
                            <span
                                className={cn(
                                    'font-normal',
                                    'text-muted-foreground',
                                )}
                            >
                                {__(
                                    '· last %s',
                                    time(message.thread_last_reply_at),
                                )}
                            </span>
                        )}
                    </button>
                )}
            </>
        );
    }

    return (
        <div
            className={cn(
                'duration-700',
                'flex',
                'gap-3',
                'group',
                'hover:bg-muted/40',
                'pb-0.5',
                'px-4',
                'relative',
                'transition-colors',

                header ? 'pt-2' : 'pt-0.5',
                highlighted && 'bg-primary/15',
                // A former member's (their data erased): faded.
                !message.author && 'opacity-70',
                mentionsMe && 'bg-amber-500/5',
                mentionsMe && 'border-amber-500',
                mentionsMe && 'border-l-2',
            )}
            data-dimmed={deleted ? undefined : dimmed}
            data-former={message.author ? undefined : true}
            data-message={message.id}
            data-slot="chat-message"
        >
            <div className={cn('relative', 'shrink-0', 'w-10')} data-dim>
                {/* No author: a former member's, a blank avatar. */}
                {header ? (
                    <UserAvatar
                        api={api}
                        id={message.author}
                        presence
                        size="lg"
                        workspaceId={workspaceId}
                    />
                ) : (
                    // Out of the flow: it never makes the row taller.
                    <time
                        className={cn(
                            'absolute',
                            'group-hover:visible',
                            'invisible',
                            'leading-5',
                            'right-0',
                            'tabular-nums',
                            'text-[10px]',
                            'text-muted-foreground',
                            'top-0.5',
                            'whitespace-nowrap',
                        )}
                        dateTime={message.created_at}
                    >
                        {time(message.created_at)}
                    </time>
                )}
            </div>
            <div
                className={cn('flex', 'flex-1', 'flex-col', 'min-w-0')}
                data-dim
            >
                {header && (
                    <div className={cn('flex', 'gap-2', 'items-baseline')}>
                        <User
                            api={api}
                            className={cn(
                                'font-semibold',
                                'text-sm',
                                'truncate',
                            )}
                            id={message.author}
                            workspaceId={workspaceId}
                        />
                        <ViaAppBadge
                            className={cn('self-center')}
                            via={message.via_app}
                        />
                        <time
                            className={cn(
                                'shrink-0',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                            dateTime={message.created_at}
                        >
                            {time(message.created_at)}
                        </time>
                        {message.pinned && !deleted && (
                            <span
                                className={cn(
                                    'flex',
                                    'gap-0.5',
                                    'items-center',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                                data-slot="chat-pinned"
                            >
                                <Pin className={cn('size-3')} />
                                {__('Pinned')}
                            </span>
                        )}
                    </div>
                )}
                {!header && message.pinned && !deleted && (
                    <span
                        className={cn(
                            'flex',
                            'gap-0.5',
                            'items-center',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                        data-slot="chat-pinned"
                    >
                        <Pin className={cn('size-3')} />
                        {__('Pinned')}
                    </span>
                )}
                {content}
                {error && (
                    <p
                        className={cn('text-destructive', 'text-xs')}
                        data-dim-not
                        role="alert"
                    >
                        {error}
                    </p>
                )}
            </div>
            {!editing && actions && (
                <div
                    className={cn(
                        '-top-3',
                        'absolute',
                        'bg-background',
                        'border',
                        'flex',
                        'focus-within:opacity-100',
                        'group-hover:opacity-100',
                        'opacity-0',
                        'right-4',
                        'rounded-md',
                        'shadow-xs',
                    )}
                    data-slot="chat-message-actions"
                >
                    {reactable &&
                        QUICK_REACTIONS.map((value) => (
                            <Button
                                aria-label={__('React with %s', value)}
                                key={value}
                                size="icon-sm"
                                title={__('React with %s', value)}
                                variant="ghost"
                                onClick={() => react(value, true)}
                            >
                                {value}
                            </Button>
                        ))}
                    {reactable && (
                        <EmojiPicker
                            custom={customReactions}
                            side="top"
                            onPick={(e) => {
                                const value = reactionValue(e);
                                if (value) react(value, true);
                            }}
                        >
                            <Button
                                aria-label={__('Add a reaction')}
                                size="icon-sm"
                                title={__('Add a reaction')}
                                variant="ghost"
                            >
                                <SmilePlus />
                            </Button>
                        </EmojiPicker>
                    )}
                    {can.thread && onThread && (
                        <Button
                            aria-label={__('Reply in thread')}
                            size="icon-sm"
                            title={__('Reply in thread')}
                            variant="ghost"
                            onClick={onThread}
                        >
                            <MessagesSquare />
                        </Button>
                    )}
                    {can.quote && onQuote && (
                        <Button
                            aria-label={__('Quote')}
                            size="icon-sm"
                            title={__('Quote')}
                            variant="ghost"
                            onClick={onQuote}
                        >
                            <Quote />
                        </Button>
                    )}
                    {/* A reminder already set: removed from here instead. */}
                    {onUnremind ? (
                        <Button
                            aria-label={__('Remove the reminder')}
                            size="icon-sm"
                            title={__('Remove the reminder')}
                            variant="ghost"
                            onClick={onUnremind}
                        >
                            <BellOff />
                        </Button>
                    ) : (
                        onRemind && (
                            <Button
                                aria-label={__('Remind me about this')}
                                size="icon-sm"
                                title={__('Remind me about this')}
                                variant="ghost"
                                onClick={onRemind}
                            >
                                <BellPlus />
                            </Button>
                        )
                    )}
                    {can.pin && onPin && (
                        <Button
                            aria-label={
                                message.pinned ? __('Unpin') : __('Pin')
                            }
                            size="icon-sm"
                            title={message.pinned ? __('Unpin') : __('Pin')}
                            variant="ghost"
                            onClick={() => pin(!message.pinned)}
                        >
                            {message.pinned ? <PinOff /> : <Pin />}
                        </Button>
                    )}
                    {can.edit && (
                        <Button
                            aria-label={__('Edit')}
                            size="icon-sm"
                            title={__('Edit')}
                            variant="ghost"
                            onClick={() => onEditingChange(true)}
                        >
                            <Pencil />
                        </Button>
                    )}
                    {can.delete && (
                        <Button
                            aria-label={__('Delete')}
                            confirmOnClick={{
                                message: __(
                                    'It will show as deleted for everyone.',
                                ),
                                title: __('Delete this message?'),
                            }}
                            size="icon-sm"
                            title={__('Delete')}
                            variant="ghost"
                            onClick={() =>
                                void onDelete()
                                    .then(() => setError(null))
                                    .catch((err: unknown) =>
                                        fail(
                                            err,
                                            __(
                                                'The message could not be deleted.',
                                            ),
                                        ),
                                    )
                            }
                        >
                            <Trash2 />
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}

interface IChatPendingMessageProps {
    /** The user's id, for their avatar and name. */
    me: string;
    message: IPendingMessage;
    /** Drops it. */
    onDiscard: () => void;
    /** Sends it again. */
    onRetry: () => void;
}

/**
 * A message the user is sending: faded while sending, with why it failed
 * and Retry and Discard buttons when it did.
 */
function ChatPendingMessage({
    me,
    message,
    onDiscard,
    onRetry,
}: IChatPendingMessageProps) {
    const { __, __n } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const failed = message.status === 'failed';
    const why: Record<NonNullable<IPendingMessage['failure']>, string> = {
        network: __('Not sent: the connection failed.'),
        quota: __(
            'Not sent: the workspace reached its plan’s message limit. Ask an admin.',
        ),
        'read-only': __('Not sent: this chat is read-only now.'),
        refused: __('Not sent: the message was refused.'),
    };
    return (
        <div
            className={cn('flex', 'gap-3', 'px-4', 'py-0.5')}
            data-pending={message.status}
            data-slot="chat-pending-message"
        >
            <div className={cn('shrink-0', 'w-10')}>
                <UserAvatar
                    api={api}
                    id={me}
                    size="lg"
                    workspaceId={workspace?.id ?? ''}
                />
            </div>
            <div
                className={cn('flex', 'flex-1', 'flex-col', 'gap-1', 'min-w-0')}
            >
                <p
                    className={cn(
                        'wrap-break-word',
                        'text-sm',
                        'whitespace-pre-wrap',
                        !failed && 'opacity-60',
                    )}
                >
                    {message.body}
                </p>
                {message.voice ? (
                    <span className={cn('text-muted-foreground', 'text-xs')}>
                        {__('Voice message')}
                    </span>
                ) : (
                    (message.files?.length ?? 0) > 0 && (
                        <span
                            className={cn(
                                'flex',
                                'gap-1',
                                'items-center',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                        >
                            <Paperclip className={cn('size-3')} />
                            {__n(
                                '%d file',
                                '%d files',
                                message.files!.length,
                                message.files!.length,
                            )}
                        </span>
                    )
                )}
                {failed ? (
                    <div
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                        )}
                    >
                        <span
                            className={cn('text-destructive', 'text-xs')}
                            role="alert"
                        >
                            {why[message.failure ?? 'network']}
                        </span>
                        {message.failure !== 'read-only' && (
                            <Button
                                size="xs"
                                variant="outline"
                                onClick={onRetry}
                            >
                                <RotateCw />
                                {__('Retry')}
                            </Button>
                        )}
                        <Button size="xs" variant="ghost" onClick={onDiscard}>
                            <X />
                            {__('Discard')}
                        </Button>
                    </div>
                ) : (
                    <span className={cn('text-muted-foreground', 'text-xs')}>
                        {__('Sending…')}
                    </span>
                )}
            </div>
        </div>
    );
}

/** Who else is typing: "Ann is typing…", "Ann and Bob are typing…". */
function ChatTypingIndicator({
    className,
    typists,
}: {
    className?: string;
    typists: string[];
}) {
    const { __ } = useI18N();
    const name = useNames(typists);
    let text = '';
    if (typists.length === 1) {
        text = __('%s is typing…', name(typists[0]));
    } else if (typists.length === 2) {
        text = __(
            '%1$s and %2$s are typing…',
            name(typists[0]),
            name(typists[1]),
        );
    } else if (typists.length > 2) {
        text = __('Several people are typing…');
    }
    return (
        <p
            aria-live="polite"
            className={cn(
                'h-4',
                'px-1',
                'text-muted-foreground',
                'text-xs',
                'truncate',

                className,
            )}
            data-slot="chat-typing"
        >
            {text}
        </p>
    );
}

export {
    ChatMessage,
    ChatPendingMessage,
    ChatSystemMessage,
    ChatTypingIndicator,
};
