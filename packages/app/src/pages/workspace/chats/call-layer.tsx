import * as React from 'react';
import { Link } from 'react-router';

import { useBuiltinBackgrounds } from '@busypeople/app/pages/workspace/chats/call-backgrounds';
import { Conversation } from '@busypeople/app/pages/workspace/chats/conversation';
import { useCallBackgrounds } from '@busypeople/app/pages/workspace/chats/use-call-backgrounds';
import { useChatNames } from '@busypeople/app/pages/workspace/chats/use-chat-names';
import { useChatPermissions } from '@busypeople/app/pages/workspace/chats/use-chat-permissions';
import usePlatform from '@busypeople/app/platform/use';
import { callGuests } from '@busypeople/lib/chats/calls';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Avatar } from '@busypeople/ui/components/avatar';
import { CallGuests } from '@busypeople/ui/components/call-guests';
import { CallView } from '@busypeople/ui/components/call-view';
import { IncomingCall } from '@busypeople/ui/components/incoming-call';
import { InviteBot } from '@busypeople/ui/components/invite-bot';
import { User, UserAvatar } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import type { ICallPlace } from '@busypeople/ui/hooks/calls/context';
import useCalls from '@busypeople/ui/hooks/calls/use';
import useCallBotActions from '@busypeople/ui/hooks/calls/use-call-bot-actions';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkHours from '@busypeople/ui/hooks/work-hours/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { callOthers } from '@busypeople/ui/lib/call-people';
import { cn } from '@busypeople/ui/lib/utils';

import { toast } from 'sonner';

/**
 * How many replies a message's thread has (the call's chat), kept up as
 * replies come; 0 without a message.
 */
function useThreadReplies(chatId?: string, messageId?: null | string) {
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { onConnected, subscribe } = useRealtime();
    const workspaceId = workspace?.id;
    const [count, setCount] = React.useState(0);
    React.useEffect(() => {
        setCount(0);
        if (!workspaceId || !chatId || !messageId) return;
        let cancelled = false;
        const read = () =>
            api
                .chatsIdMessagesMessageIdThreadGet(
                    workspaceId,
                    chatId,
                    messageId,
                    undefined,
                    1,
                )
                .then((res) => {
                    if (!cancelled) {
                        setCount(res.data.root.thread_replies_count ?? 0);
                    }
                })
                .catch(() => undefined);
        void read();
        // A reply in it, or one gone: read again.
        const off = subscribe((frame) => {
            if (
                frame.type !== 'chat.event' ||
                frame.workspace !== workspaceId ||
                frame.chat !== chatId
            ) {
                return;
            }
            const event = frame.data as {
                data?: { thread_root?: null | string };
                type: string;
            };
            if (
                event.type.startsWith('message.') &&
                event.data?.thread_root === messageId
            ) {
                void read();
            }
        });
        // Missed while away: they never come again.
        const offConnected = onConnected(({ reconnected }) => {
            if (reconnected) void read();
        });
        return () => {
            cancelled = true;
            off();
            offConnected();
        };
    }, [api, chatId, messageId, onConnected, subscribe, workspaceId]);
    return count;
}

/**
 * Calls over the whole dashboard: the call ringing for the user, and the
 * call they are in, kept while they move around the app. `layout="page"`:
 * the call is the only content (the desktop's call window), full size.
 */
export function CallLayer({
    layout = 'floating',
}: {
    /** Over the app (the corner panel), or the whole page. */
    layout?: 'floating' | 'page';
}) {
    const calls = useCalls();
    const { __ } = useI18N();
    const memberName = useMemberName();
    const { chats, workspaceAdmin } = useChats();
    const workHours = useWorkHours();
    const chatPermissions = useChatPermissions();
    const { workspaces: workspacesAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { severalWorkspaces } = usePlatform();
    const { user } = useAuth();
    const workspaceId = workspace?.id ?? '';
    const { active, incoming } = calls;
    const incomingChat = incoming?.chat ? chats.get(incoming.chat) : undefined;
    const activeChat = active?.chatId ? chats.get(active.chatId) : undefined;
    const name = useChatNames(
        [incomingChat, activeChat].filter((c) => c !== undefined),
    );

    const others = active ? callOthers(active, user?.id) : [];
    const guests = active ? callGuests(active.call) : null;
    const members = useMembers(workspacesAPI, workspaceId, [
        ...others.filter((o) => !guests?.has(o.user)).map((o) => o.user),
        ...(active?.screenTakenBy ? [active.screenTakenBy] : []),
        // Who ended the call, said in the notice.
        ...(calls.notice?.kind === 'ended' && calls.notice.by
            ? [calls.notice.by]
            : []),
    ]);
    const nameOf = (id: string) => guests?.get(id) || memberName(members[id]);

    // The call's chat: the thread of its message in the chat, beside the
    // video in the big window (for those who can read the chat).
    const activeCan = activeChat
        ? chatPermissions(activeChat, {
              outsideWorkHours: workHours.restricted.chat,
              workspaceAdmin,
          })
        : null;
    const callThread =
        active?.call.message && activeChat && activeCan?.read ? (
            <Conversation
                can={activeCan}
                chat={activeChat}
                key={active.call.message}
                readOnly={null}
                thread={active.call.message}
            />
        ) : undefined;

    const builtins = useBuiltinBackgrounds();
    const backgrounds = useCallBackgrounds();

    // Who may end it for everyone: who started it, the chat's admins, and
    // who created the event.
    const canEnd =
        !!active &&
        (active.call.started_by === user?.id ||
            !!active.event?.organizer ||
            (activeChat?.membership?.role === 'admin' &&
                !activeChat.membership.pending));
    // People from outside the workspace: who started the call of a public
    // channel invites them.
    const { guests: guestSettings } = useWorkspaceSettings();
    const { mailingEnabled } = usePublicSettings();
    const canInvite =
        guestSettings.access === 'on' &&
        mailingEnabled &&
        !!active &&
        active.call.started_by === user?.id &&
        activeChat?.kind === 'channel' &&
        activeChat.visibility === 'public';
    // An integration's bot: who may comes with the call itself.
    const botActions = useCallBotActions();
    const place: ICallPlace | null = active?.event
        ? { event: active.event }
        : active?.chatId
          ? { chatId: active.chatId }
          : null;
    // The project last given with a bot, for "Invite again".
    const botProjects = React.useRef(new Map<string, null | string>());
    const inviteBot =
        active?.call.can_invite_bot && place
            ? async (
                  botName: string,
                  invitation: { bot: string; project?: null | string },
              ) => {
                  botProjects.current.set(
                      invitation.bot,
                      invitation.project ?? null,
                  );
                  await botActions.invite(
                      place,
                      active.call.id,
                      botName,
                      invitation,
                  );
              }
            : undefined;
    const replies = useThreadReplies(
        active?.chatId,
        activeCan?.read ? active?.call.message : undefined,
    );

    // Why the user is out of the call, said once.
    const notice = (() => {
        const n = calls.notice;
        switch (n?.kind) {
            case 'full':
                return {
                    text: __(
                        'It has as many people as it can take. Try again when someone leaves.',
                    ),
                    title: __('The call is full'),
                };
            case 'lost':
                return {
                    text: __(
                        'The connection to the call was lost. Join it again.',
                    ),
                    title: __('You are no longer in the call'),
                };
            case 'no_server':
                return {
                    text: __(
                        'No media server can take the call for now. Try again in a few minutes.',
                    ),
                    title: __('Calls are unavailable for now'),
                };
            case 'replaced':
                return {
                    text: __(
                        'You joined it from another tab or window, which took it over.',
                    ),
                    title: __('The call continues elsewhere'),
                };
            case 'quota':
                return {
                    text: __(
                        'The workspace used up the call hours its plan includes this month. Calls are possible again next month, or ask an admin about a larger plan.',
                    ),
                    title: __('Monthly call hours used up'),
                };
            case 'refused':
                return {
                    text: n.message || __('The call could not be joined.'),
                    title: __('The call could not be joined'),
                };
            case 'revoked':
                return {
                    text: __('Your invitation to this call was withdrawn.'),
                    title: __('You are no longer in the call'),
                };
            case 'ended': {
                const who = n.by ? nameOf(n.by) : null;
                return {
                    text:
                        n.reason === 'expired'
                            ? __('Calls end after 12 hours.')
                            : n.reason === 'admin'
                              ? who
                                  ? __(
                                        '%s, an admin, ended it for everyone.',
                                        who,
                                    )
                                  : __('An admin ended it for everyone.')
                              : n.reason === 'event'
                                ? __('It was ended for everyone.')
                                : who
                                  ? __('%s ended it for everyone.', who)
                                  : __('Who started it ended it for everyone.'),
                    title: __('The call ended'),
                };
            }
            default:
                return { text: '', title: '' };
        }
    })();

    return (
        <>
            <AlertDialog
                open={!!calls.notice}
                onOpenChange={(open) => !open && calls.clearNotice()}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{notice.title}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {notice.text}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogAction>{__('OK')}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <IncomingCall
                caller={
                    incoming?.started_by ? (
                        <div
                            className={cn(
                                'flex',
                                'flex-col',
                                'gap-2',
                                'items-center',
                                'max-w-full',
                                'min-w-0',
                            )}
                        >
                            <UserAvatar
                                api={workspacesAPI}
                                id={incoming.started_by}
                                size="lg"
                                workspaceId={workspaceId}
                            />
                            {/* A long name or email ellipsizes, centered. */}
                            <User
                                api={workspacesAPI}
                                className={cn(
                                    'block',
                                    'font-medium',
                                    'max-w-full',
                                    'truncate',
                                )}
                                id={incoming.started_by}
                                workspaceId={workspaceId}
                            />
                        </div>
                    ) : null
                }
                chatName={incomingChat ? name(incomingChat) : ''}
                open={!!incoming}
                video={incoming?.kind === 'video'}
                // The window shows several workspaces: which one rings.
                workspaceName={
                    severalWorkspaces ? workspace?.name || undefined : undefined
                }
                onAnswer={(kind) => void calls.answer(kind)}
                onDecline={() => void calls.decline()}
                onDismiss={calls.dismiss}
            />
            <CallView
                avatarOf={(id) =>
                    guests?.has(id) ? (
                        <Avatar colorKey={id} name={nameOf(id)} size="sm" />
                    ) : (
                        <UserAvatar
                            api={workspacesAPI}
                            id={id}
                            size="sm"
                            workspaceId={workspaceId}
                        />
                    )
                }
                backgrounds={{ ...backgrounds, builtins }}
                calls={calls}
                controls={
                    (canInvite && active.chatId) || inviteBot ? (
                        <>
                            {canInvite && active.chatId && (
                                <CallGuests
                                    call={active.call}
                                    chatId={active.chatId}
                                    key={active.call.id}
                                />
                            )}
                            {inviteBot && <InviteBot onInvite={inviteBot} />}
                        </>
                    ) : undefined
                }
                encryptedChat={activeChat?.visibility === 'private'}
                layout={layout}
                me={user?.id}
                nameOf={nameOf}
                side={callThread}
                sideCount={replies}
                title={
                    active &&
                    (active.event ? (
                        active.event.title
                    ) : (
                        <Link
                            className={cn('hover:underline')}
                            to={`/chats/${active.chatId}`}
                        >
                            {activeChat ? name(activeChat) : '…'}
                        </Link>
                    ))
                }
                onEnd={canEnd ? () => void calls.end() : undefined}
                onInviteBot={
                    inviteBot &&
                    ((bot) =>
                        void inviteBot(bot.name, {
                            bot: bot.user,
                            project: botProjects.current.get(bot.user),
                        }).catch((err: unknown) =>
                            toast.error(botActions.failure(err)),
                        ))
                }
                onRemoveBot={
                    active?.call.can_remove_bot && place
                        ? (bot) =>
                              void botActions.remove(place, active.call.id, bot)
                        : undefined
                }
            />
        </>
    );
}
