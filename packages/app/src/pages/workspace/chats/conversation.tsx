import * as React from 'react';
import { Link, useSearchParams } from 'react-router';

import { MentionInvitePrompt } from '@busypeople/app/pages/workspace/chats/mention-invite-prompt';
import { PollDialog } from '@busypeople/app/pages/workspace/chats/poll-dialog';
import {
    RemindAboutDialog,
    RemindMeConfirm,
} from '@busypeople/app/pages/workspace/chats/reminders';
import { useCreateReminder } from '@busypeople/app/pages/workspace/chats/use-create-reminder';
import { useMentionInvites } from '@busypeople/app/pages/workspace/chats/use-mention-invites';
import { useMessageReminders } from '@busypeople/app/pages/workspace/chats/use-message-reminders';
import {
    type IRevealed,
    useReveal,
} from '@busypeople/app/pages/workspace/chats/use-reveal';
import { useOpenIntegrationSettings } from '@busypeople/app/pages/workspace/integrations/use-open-settings';
import { callPayload } from '@busypeople/lib/chats/calls';
import { draftKey, noteDraft } from '@busypeople/lib/chats/drafts';
import { isSelfChat } from '@busypeople/lib/chats/list';
import {
    decodeMentions,
    type IMentionPick,
    mentionedIds,
    messagePermissions,
} from '@busypeople/lib/chats/messages';
import type { IChatPermissions } from '@busypeople/lib/chats/permissions';
import { foldReactions } from '@busypeople/lib/chats/reactions';
import {
    type IRemindCommand,
    readRemindCommand,
} from '@busypeople/lib/chats/remindme-command';
import { latestSeq } from '@busypeople/lib/chats/timeline';
import type { IPrivateFile } from '@busypeople/lib/e2ee/files';
import type {
    ChatsChatOutput as Chat,
    ChatsMessageOutput as Message,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { ChatAddMenu } from '@busypeople/ui/components/chat-add-menu';
import {
    ChatComposer,
    type IChatCommand,
} from '@busypeople/ui/components/chat-composer';
import { ChatEditHistory } from '@busypeople/ui/components/chat-edit-history';
import { ChatExcerpt } from '@busypeople/ui/components/chat-excerpt';
import {
    ChatMessage,
    ChatPendingMessage,
    ChatTypingIndicator,
} from '@busypeople/ui/components/chat-message';
import { ChatTimeline } from '@busypeople/ui/components/chat-timeline';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useCalls from '@busypeople/ui/hooks/calls/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import type { IOutgoing } from '@busypeople/ui/hooks/chats/use-post-message';
import useChatTimeline from '@busypeople/ui/hooks/chats/use-timeline';
import useTyping from '@busypeople/ui/hooks/chats/use-typing';
import useUploads from '@busypeople/ui/hooks/chats/use-uploads';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberDisplayName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import usePrivateChats from '@busypeople/ui/hooks/private-chats/use';
import useStorage from '@busypeople/ui/hooks/storage/use';
import useReturnFocus from '@busypeople/ui/hooks/use-return-focus';
import useWorkHours from '@busypeople/ui/hooks/work-hours/use';
import useCallsClosed from '@busypeople/ui/hooks/work-hours/use-calls-closed';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ChartBar, Lock, Paperclip } from 'lucide-react';

/** A message opened from a link stands out this long. */
const HIGHLIGHT_MS = 3_000;
/** Loading shows a placeholder only past this, so fast loads don't flash. */
const SKELETON_DELAY_MS = 300;

interface IConversationProps {
    /** The chat's actions (call, pinned messages…), as `/` commands. */
    actions?: IChatCommand[];
    /** A direct chat with a bot that only sends messages: none is written. */
    botOnlySends?: boolean;
    can: IChatPermissions;
    chat: Chat;
    /** Nothing can be written for now: the message box is disabled. */
    disabled?: boolean;
    /** Shown instead of the message box when nothing can be written. */
    readOnly: React.ReactNode;
    /** The first message of the thread to show, instead of the chat. */
    thread?: string;
}

/**
 * A chat's messages (or one thread's) and the box to write one: sending,
 * quoting, polls, editing (Up arrow edits the user's last message),
 * deleting, reactions, pins, the edit history, who is typing, and reading
 * as the latest messages show.
 *
 * In the URL, `?message=<id>` opens the chat at a message (a link, a pin, a
 * quote) and leaves once handled; `?thread=<id>` opens a thread next to it.
 */
/** A voice message's details, in its payload. */
interface IVoicePayload {
    voice?: { duration_ms: number; waveform?: number[] };
}

/** A shown private message's files, as its ciphertext carried them. */
function keptFiles(message: Message): IPrivateFile[] | undefined {
    const files = (message.files ?? []) as (NonNullable<
        Message['files']
    >[number] & { key?: string })[];
    const kept = files
        .filter((f) => f.key)
        .map((f) => ({
            height: f.height ?? undefined,
            id: f.id,
            key: f.key!,
            mimeType: f.mime_type,
            name: f.name,
            size: f.size,
            width: f.width ?? undefined,
        }));
    return kept.length ? kept : undefined;
}

/** In place of the composer, while this device can't write in a private chat. */
function PrivateChatNotice({
    self,
    state,
}: {
    /** Notes to self: only the user's other devices can add this one. */
    self: boolean;
    state: 'loading' | 'unavailable' | 'waiting';
}) {
    const { __ } = useI18N();
    if (state === 'loading') return null;
    return (
        <Alert>
            <Lock />
            <AlertDescription>
                {state === 'waiting' && self ? (
                    __(
                        'This chat is end-to-end encrypted. This device can write once another of your devices adds it, which happens when it is online.',
                    )
                ) : state === 'waiting' ? (
                    __(
                        'This chat is end-to-end encrypted. This device can write once another member’s device adds it, which happens when one of them is online.',
                    )
                ) : (
                    <span>
                        {__(
                            'This chat is end-to-end encrypted. Set up encryption on this device to read and write in it.',
                        )}{' '}
                        <Link
                            className={cn('underline')}
                            to="/preferences/encryption"
                        >
                            {__('Encryption settings')}
                        </Link>
                    </span>
                )}
            </AlertDescription>
        </Alert>
    );
}

export function Conversation({
    actions,
    botOnlySends = false,
    can,
    chat,
    disabled,
    readOnly,
    thread,
}: IConversationProps) {
    const { __ } = useI18N();
    const { user } = useAuth();
    const { workspaceAdmin } = useChats();
    const { restricted } = useWorkHours();
    const openSettings = useOpenIntegrationSettings();
    const callsClosed = useCallsClosed();
    const { chats: limits } = useWorkspaceSettings();
    const { workspaces: workspacesAPI } = useAPI();
    const { workspace } = useWorkspace();
    const [params, setParams] = useSearchParams();
    const me = user?.id ?? '';
    const storage = useStorage();
    // Only the chat's own messages open from `?message=`.
    const opened = thread ? null : params.get('message');
    const [around] = React.useState(opened ?? undefined);
    // A private chat: messages encrypted on send, decrypted to show.
    const isPrivate = chat.visibility === 'private';
    const privateChats = usePrivateChats();
    const calls = useCalls();
    const { chatState, seal: sealFor, watch } = privateChats;
    // Its group restarted while sending: caught up, then sent again.
    const recover = React.useMemo(
        () => (isPrivate ? () => privateChats.recover(chat.id) : undefined),
        [chat.id, isPrivate, privateChats],
    );
    React.useEffect(
        () => (isPrivate ? watch(chat) : undefined),
        // The chat once, and again as it changes (a commit, a member).
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [chat.id, chat.mls_epoch, chat.membership?.pending, isPrivate, watch],
    );
    // The messages as shown (decrypted), for an edit to keep the files
    // and voice of the message it changes.
    const shownRef = React.useRef<Message[]>([]);
    const seal = React.useMemo(
        () =>
            isPrivate
                ? (id: string, body: string, extra: IOutgoing) => {
                      const edited = extra.editing
                          ? shownRef.current.find((m) => m.id === id)
                          : undefined;
                      if (extra.reaction) {
                          return sealFor(chat.id, id, {
                              body: '',
                              reaction: extra.reaction,
                          });
                      }
                      return sealFor(chat.id, id, {
                          body,
                          files: edited
                              ? keptFiles(edited)
                              : extra.privateFiles?.length
                                ? extra.privateFiles
                                : undefined,
                          voice: edited
                              ? (edited.payload as IVoicePayload | undefined)
                                    ?.voice
                              : extra.voice,
                      });
                  }
                : undefined,
        [chat.id, isPrivate, sealFor],
    );
    const {
        addPollOption,
        closePoll,
        deleteMessage,
        discard,
        edit,
        error,
        generation,
        jumpTo,
        jumpToLatest,
        lastReadOnOpen,
        loading,
        loadingNewer,
        loadingOlder,
        loadNewer,
        loadOlder,
        markRead,
        pin,
        react,
        retry,
        root,
        send,
        sendPoll,
        target,
        timeline,
        vote,
    } = useChatTimeline(
        {
            id: chat.id,
            // A preview: nothing to mark new.
            lastReadSeq: can.preview
                ? chat.last_seq
                : (chat.membership?.last_read_seq ?? 0),
            lastSeq: chat.last_seq,
        },
        can.read,
        { around, recover, seal, thread },
    );
    // What private messages say, as far as this device can read them.
    const reveal = useReveal(chat);
    // People the user mentions outside the channel: offered to invite.
    const mentionInvites = useMentionInvites(chat, me);
    const shown = React.useMemo(
        () =>
            isPrivate
                ? {
                      ...timeline,
                      // Reactions travel as messages: shown on their target.
                      messages: foldReactions(
                          timeline.messages.map(reveal),
                          (m) =>
                              (m as Message & IRevealed).privateReaction ??
                              null,
                      ),
                  }
                : timeline,
        [isPrivate, reveal, timeline],
    );
    const shownRoot = root ? reveal(root) : root;
    // Reactions aren't shown, but they're read with the rest.
    const readSeq = latestSeq(timeline);
    React.useEffect(() => {
        shownRef.current = shown.messages;
    }, [shown]);
    const privateState = isPrivate ? chatState(chat.id) : 'ready';
    const { typing, typists } = useTyping(chat.id, thread);
    const uploads = useUploads(chat.id, { encrypted: isPrivate });
    const filePicker = React.useRef<HTMLInputElement>(null);
    // Private chats take no polls (the server refuses them); their files
    // are encrypted here.
    const plaintext = !isPrivate;
    const [editing, setEditing] = React.useState<string | null>(null);
    const [historyOf, setHistoryOf] = React.useState<string | null>(null);
    const [quoting, setQuoting] = React.useState<Message | null>(null);
    const [highlight, setHighlight] = React.useState<string | null>(null);
    const [polling, setPolling] = React.useState(false);
    // `/remindme` read (never sent), shown over the box to confirm; and
    // the message a reminder is being set about.
    const [remindMe, setRemindMe] = React.useState<null | {
        command: IRemindCommand;
        text: string;
    }>(null);
    const [remindAbout, setRemindAbout] = React.useState<Message | null>(null);
    // The command put back in the box to edit: a new box with it.
    const [composerSeed, setComposerSeed] = React.useState<{
        initial?: { picks: IMentionPick[]; text: string };
        key: number;
    }>({ key: 0 });
    // The people a reminder command names, to put it back as written.
    const memberDisplayName = useMemberDisplayName();
    const commandMembers = useMembers(
        workspacesAPI,
        workspace?.id,
        mentionedIds(remindMe?.text ?? ''),
    );
    const createReminder = useCreateReminder(chat.id, isPrivate);
    // The user's reminders about its messages: removed from the message.
    const messageReminders = useMessageReminders(chat.id);
    // The `/` commands offered in the message box.
    const commands = React.useMemo<IChatCommand[]>(
        () =>
            [
                ...(actions ?? []),
                // No polls in private chats.
                ...(plaintext
                    ? [
                          {
                              description: __('Creates a poll.'),
                              name: 'poll',
                              run: () => setPolling(true),
                              usage: '/poll',
                          },
                      ]
                    : []),
                {
                    description: __(
                        'Sets a reminder, for example “/remindme call Bob tomorrow at 9:00”.',
                    ),
                    name: 'remindme',
                    usage: __('/remindme <what> <when>'),
                },
                {
                    description: __(
                        'Reminds someone else, for example “/remind @Paul send the quote on Monday”.',
                    ),
                    name: 'remind',
                    usage: __('/remind @someone <what> <when>'),
                },
            ].sort((a, b) => a.name.localeCompare(b.name)),
        [__, actions, plaintext],
    );
    // Dialogs and the reminder chip closed: the focus back where it was
    // (the message box), to go on with the keyboard.
    useReturnFocus(polling);
    useReturnFocus(remindAbout !== null);
    useReturnFocus(historyOf !== null);
    useReturnFocus(remindMe !== null);
    const [slow, setSlow] = React.useState(false);
    // `@channel` and `@here`: not offered where they'd notify nobody.
    const everyone = can.everyone;

    // `?message=`: open it (on opening, the timeline already did), then
    // take it out of the URL, so opening the same message again works.
    const handled = React.useRef(opened);
    React.useEffect(() => {
        if (!opened) return;
        if (opened !== handled.current) jumpTo(opened);
        handled.current = null;
        setParams(
            (p) => {
                p.delete('message');
                return p;
            },
            { replace: true },
        );
    }, [jumpTo, opened, setParams]);

    // A placeholder only for a load that takes a while.
    React.useEffect(() => {
        if (!loading) {
            setSlow(false);
            return;
        }
        const timer = setTimeout(() => setSlow(true), SKELETON_DELAY_MS);
        return () => clearTimeout(timer);
    }, [loading]);

    // The message jumped to stands out for a moment.
    React.useEffect(() => {
        if (!target) return;
        setHighlight(target);
        const timer = setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
        return () => clearTimeout(timer);
    }, [target, /* effect dep */ generation]);

    // Sets URL parameters, keeping the others.
    const go = (values: Record<string, string>) =>
        setParams((p) => {
            for (const [key, value] of Object.entries(values)) {
                p.set(key, value);
            }
            return p;
        });

    // Up arrow in the empty box: the user's last message, if editable.
    const editLast = () => {
        const last = [...shown.messages]
            .reverse()
            .find((m) => m.author === me && m.kind === 'text' && !m.deleted_at);
        if (last && can.write) setEditing(last.id);
    };

    // A call message's Join: its call, unless this tab is in it already.
    const joinCall = (message: Message) => {
        const payload =
            message.kind === 'call' ? callPayload(message.payload) : null;
        if (!payload || payload.state !== 'ongoing') return undefined;
        if (calls.active?.call.id === payload.call) return undefined;
        return () => void calls.join(chat.id, payload.kind);
    };

    if (!can.read) return null;

    const mentionInvite = (message: Message) => {
        const invite = mentionInvites.invites.get(message.id);
        return invite ? (
            <MentionInvitePrompt
                canInvite={can.invite}
                invite={invite}
                onDismiss={() => mentionInvites.dismiss(message.id)}
                onInvite={() => mentionInvites.invite(message.id)}
            />
        ) : null;
    };

    const renderMessage = (message: Message, header: boolean) => (
        <>
            <ChatMessage
                can={messagePermissions(message, chat, {
                    botOnlySends,
                    id: me,
                    outsideWorkHours: restricted.chat,
                    workspaceAdmin,
                    write: can.write,
                })}
                customReactions={!isPrivate}
                // Not for what was being edited before the bot changed.
                editing={editing === message.id && !botOnlySends}
                everyone={everyone}
                header={header}
                highlighted={highlight === message.id}
                joinCallBlocked={callsClosed}
                maxLength={limits.messageMaxLength}
                me={me}
                message={message}
                quoted={
                    message.reply_to
                        ? (shown.messages.find(
                              (m) => m.id === message.reply_to,
                          ) ?? null)
                        : undefined
                }
                onAddOption={(text) => addPollOption(message.id, text)}
                onClosePoll={() => closePoll(message.id)}
                onDelete={() => deleteMessage(message.id)}
                onEdit={(body) => edit(message.id, body)}
                onEditingChange={(on) => setEditing(on ? message.id : null)}
                onHistory={() => setHistoryOf(message.id)}
                onJoinCall={joinCall(message)}
                onOpenQuote={() =>
                    message.reply_to && go({ message: message.reply_to })
                }
                onPin={(pinned) => pin(message.id, pinned)}
                onQuote={() => setQuoting(message)}
                onReact={(emoji, on) => react(message.id, emoji, on)}
                onRemind={() => setRemindAbout(message)}
                onSettings={openSettings}
                // In a thread, its messages have no thread of their own.
                onThread={thread ? undefined : () => go({ thread: message.id })}
                onUnremind={
                    messageReminders.byMessage.has(message.id)
                        ? () => void messageReminders.remove(message.id)
                        : undefined
                }
                onVote={(options) => vote(message.id, options)}
            />
            {mentionInvite(message)}
        </>
    );

    return (
        <div
            className={cn('flex', 'flex-1', 'flex-col', 'gap-2', 'min-h-0')}
            data-slot={thread ? 'chat-thread' : 'chat-conversation'}
        >
            {thread && shownRoot && (
                <div className={cn('border-b', 'pb-2')}>
                    {renderMessage(shownRoot, true)}
                </div>
            )}
            {error ? (
                <Alert variant="destructive">
                    <AlertDescription>
                        {thread
                            ? __('The thread could not be loaded.')
                            : __('The messages could not be loaded.')}
                    </AlertDescription>
                </Alert>
            ) : loading ? (
                <div className={cn('flex', 'flex-1', 'flex-col', 'gap-3')}>
                    {slow && (
                        <>
                            <Skeleton className={cn('h-10', 'w-2/3')} />
                            <Skeleton className={cn('h-10', 'w-1/2')} />
                            <Skeleton className={cn('h-10', 'w-3/5')} />
                        </>
                    )}
                </div>
            ) : (
                <ChatTimeline
                    // Replaced messages (a jump): the list starts over.
                    key={generation}
                    lastReadOnOpen={lastReadOnOpen}
                    loadingNewer={loadingNewer}
                    loadingOlder={loadingOlder}
                    me={me}
                    readSeq={readSeq}
                    renderMessage={renderMessage}
                    renderPending={(pending) => (
                        <ChatPendingMessage
                            me={me}
                            message={pending}
                            onDiscard={() => discard(pending.id)}
                            onRetry={() => retry(pending.id)}
                        />
                    )}
                    start={
                        thread
                            ? __('This is the start of the thread.')
                            : undefined
                    }
                    stateKey={`${chat.id}:${thread ?? ''}`}
                    target={target}
                    timeline={shown}
                    onJumpToLatest={jumpToLatest}
                    onLoadNewer={loadNewer}
                    onLoadOlder={loadOlder}
                    // A preview: not a member, no read position to keep.
                    onRead={can.preview ? () => undefined : markRead}
                />
            )}
            {/* Over the bottom of the list: no room kept while nobody types. */}
            <div className={cn('h-0', 'relative')}>
                <ChatTypingIndicator
                    className={cn(
                        'absolute',
                        'bottom-1',
                        'inset-x-0',
                        // Hides the list under it only while shown.
                        typists.length > 0 && 'bg-background/90',
                    )}
                    typists={typists}
                />
            </div>
            {botOnlySends ? (
                readOnly
            ) : can.write && privateState !== 'ready' ? (
                <PrivateChatNotice
                    self={isSelfChat(chat)}
                    state={privateState}
                />
            ) : can.write ? (
                <>
                    {remindMe !== null && (
                        <RemindMeConfirm
                            command={remindMe.command}
                            privateChat={isPrivate}
                            onCancel={() => setRemindMe(null)}
                            onCreate={createReminder}
                            onEdit={() => {
                                setComposerSeed((seed) => ({
                                    initial: decodeMentions(
                                        remindMe.text,
                                        (id) =>
                                            commandMembers[id]
                                                ? memberDisplayName(
                                                      commandMembers[id]!,
                                                  )
                                                : id,
                                    ),
                                    key: seed.key + 1,
                                }));
                                setRemindMe(null);
                            }}
                        />
                    )}
                    <ChatComposer
                        attachments={{
                            busy: uploads.busy,
                            onAdd: uploads.add,
                            onRemove: uploads.remove,
                            ready: uploads.fileIds.length,
                            uploads: uploads.uploads,
                        }}
                        autoFocus
                        commands={commands}
                        disabled={disabled}
                        draftKey={
                            // One draft per person, chat and thread.
                            me
                                ? draftKey(me, { chat: chat.id, thread })
                                : undefined
                        }
                        everyone={everyone}
                        initial={composerSeed.initial}
                        key={composerSeed.key}
                        maxLength={limits.messageMaxLength}
                        placeholder={
                            thread
                                ? __('Reply in the thread…')
                                : __('Write a message…')
                        }
                        quote={
                            quoting
                                ? {
                                      author: (
                                          <User
                                              api={workspacesAPI}
                                              id={quoting.author}
                                              workspaceId={workspace?.id ?? ''}
                                          />
                                      ),
                                      text: (
                                          <ChatExcerpt
                                              body={quoting.body ?? ''}
                                          />
                                      ),
                                  }
                                : undefined
                        }
                        submitLabel={__('Send')}
                        tools={
                            <ChatAddMenu
                                items={[
                                    {
                                        icon: Paperclip,
                                        label: __('Files'),
                                        onSelect: () =>
                                            filePicker.current?.click(),
                                    },
                                    // No polls in private chats.
                                    ...(plaintext
                                        ? [
                                              {
                                                  icon: ChartBar,
                                                  label: __('Poll'),
                                                  onSelect: () =>
                                                      setPolling(true),
                                              },
                                          ]
                                        : []),
                                ]}
                            />
                        }
                        onDraftChange={(has) => {
                            if (me) {
                                noteDraft(
                                    storage,
                                    me,
                                    { chat: chat.id, thread },
                                    has,
                                );
                            }
                        }}
                        onEditLast={editLast}
                        onQuoteCancel={() => setQuoting(null)}
                        onSubmit={(body) => {
                            // A chat action typed whole (`/pinned`): done,
                            // not sent.
                            const action = commands.find(
                                (c) =>
                                    c.run &&
                                    body.trim().toLowerCase() === `/${c.name}`,
                            );
                            if (action?.run) {
                                action.run();
                                return;
                            }
                            // `/remindme`, `/remind`: read and confirmed,
                            // never sent.
                            const command = readRemindCommand(body, me);
                            if (command) {
                                setRemindMe({ command, text: body });
                                return;
                            }
                            const sent = send(body, {
                                files: uploads.fileIds,
                                privateFiles: uploads.privateFiles,
                                replyTo: quoting?.id,
                            });
                            // Someone mentioned who isn't in the channel:
                            // offered to invite them, under it.
                            mentionInvites.noteSent(sent, body);
                            uploads.clear();
                            setQuoting(null);
                        }}
                        onTyping={typing}
                        onVoice={
                            // Encrypted like any file in a private chat.
                            async (recording) => {
                                const ext =
                                    recording.mimeType.split('/')[1] ?? 'audio';
                                const uploaded = await uploads.uploadNow(
                                    recording.blob,
                                    `${__('Voice message')}.${ext}`,
                                );
                                send('', {
                                    files: [uploaded.id],
                                    privateFiles: uploaded.private
                                        ? [uploaded.private]
                                        : undefined,
                                    replyTo: quoting?.id,
                                    voice: {
                                        duration_ms: recording.durationMs,
                                        waveform: recording.waveform,
                                    },
                                });
                                setQuoting(null);
                            }
                        }
                    />
                </>
            ) : (
                readOnly
            )}
            {remindAbout && (
                <RemindAboutDialog
                    onOpenChange={(open) => !open && setRemindAbout(null)}
                    onPick={(when) =>
                        createReminder({ ...when, message: remindAbout.id })
                    }
                />
            )}
            {/* The "Files" item of the "+" menu. */}
            <input
                aria-hidden
                className={cn('hidden')}
                multiple
                ref={filePicker}
                tabIndex={-1}
                type="file"
                onChange={(e) => {
                    uploads.add([...(e.target.files ?? [])]);
                    e.target.value = '';
                }}
            />
            <ChatEditHistory
                chatId={chat.id}
                messageId={historyOf}
                reveal={
                    isPrivate && historyOf
                        ? (version, author) => {
                              const read = privateChats.open(chat.id, {
                                  ciphertext: version.ciphertext,
                                  epoch: version.epoch,
                                  generation: version.generation,
                                  id: historyOf,
                                  user: author,
                              });
                              return 'content' in read
                                  ? read.content.body
                                  : null;
                          }
                        : undefined
                }
                onClose={() => setHistoryOf(null)}
            />
            <PollDialog
                maxLength={limits.messageMaxLength}
                open={polling && !botOnlySends}
                onOpenChange={setPolling}
                onSend={sendPoll}
            />
        </div>
    );
}
