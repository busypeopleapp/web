import * as React from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';

import { useRecordRecent } from '@busypeople/app/layouts/palette/use-recent';
import { useCompactToggle } from '@busypeople/app/layouts/use-compact-page';
import {
    chatIcon,
    directPeer,
} from '@busypeople/app/pages/workspace/chats/chat-name';
import { Conversation } from '@busypeople/app/pages/workspace/chats/conversation';
import { ChatDetails } from '@busypeople/app/pages/workspace/chats/details';
import { ChatsGate } from '@busypeople/app/pages/workspace/chats/gate';
import { saveLastChat } from '@busypeople/app/pages/workspace/chats/last-chat';
import { usePrivateMessage } from '@busypeople/app/pages/workspace/chats/private-access';
import { useChat } from '@busypeople/app/pages/workspace/chats/use-chat';
import { useChatNames } from '@busypeople/app/pages/workspace/chats/use-chat-names';
import { useChatPermissions } from '@busypeople/app/pages/workspace/chats/use-chat-permissions';
import { useReveal } from '@busypeople/app/pages/workspace/chats/use-reveal';
import { VerifyDialog } from '@busypeople/app/pages/workspace/chats/verify-dialog';
import { useOpenIntegrationSettings } from '@busypeople/app/pages/workspace/integrations/use-open-settings';
import { callBots } from '@busypeople/lib/chats/call-bots';
import { callPeople } from '@busypeople/lib/chats/calls';
import { isSelfChat } from '@busypeople/lib/chats/list';
import {
    type IDirectPair,
    readOnlyReason,
} from '@busypeople/lib/chats/permissions';
import { isMuted } from '@busypeople/lib/chats/unread';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { CallBotLines } from '@busypeople/ui/components/call-bot-lines';
import type { IChatCommand } from '@busypeople/ui/components/chat-composer';
import { ChatPins } from '@busypeople/ui/components/chat-pins';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useCalls from '@busypeople/ui/hooks/calls/use';
import useCallBotActions from '@busypeople/ui/hooks/calls/use-call-bot-actions';
import useChats from '@busypeople/ui/hooks/chats/use';
import type { IDashboardAction } from '@busypeople/ui/hooks/dashboard/context';
import useDashboardPage from '@busypeople/ui/hooks/dashboard/use-page';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useSafetyCode from '@busypeople/ui/hooks/e2ee/use-safety-code';
import useHeader from '@busypeople/ui/hooks/header/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMember } from '@busypeople/ui/hooks/members/use-member';
import usePrivateChats from '@busypeople/ui/hooks/private-chats/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import usePresence from '@busypeople/ui/hooks/realtime/use-presence';
import useReturnFocus from '@busypeople/ui/hooks/use-return-focus';
import useWorkHours from '@busypeople/ui/hooks/work-hours/use';
import useCallsClosed from '@busypeople/ui/hooks/work-hours/use-calls-closed';
import useReopening from '@busypeople/ui/hooks/work-hours/use-reopening';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { botOnlySends, canMessageBot, isBot } from '@busypeople/ui/lib/member';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Clock,
    Home,
    Info,
    LogIn,
    MessageCircle,
    MessagesSquare,
    Phone,
    Pin,
    ShieldCheck,
    SquareArrowOutUpRight,
    Video,
    X,
} from 'lucide-react';
import { toast } from 'sonner';

/**
 * In place of the message box while previewing a public channel: read
 * only, with a way to join it and write.
 */
function PreviewBar({
    name,
    onJoin,
}: {
    name: string;
    /** Absent when it can't be joined (archived). */
    onJoin?: () => void;
}) {
    const { __ } = useI18N();
    return (
        <div
            className={cn(
                'bg-muted/50',
                'border',
                'flex',
                'flex-col',
                'gap-3',
                'items-center',
                'p-4',
                'rounded-lg',
                'text-center',
            )}
            data-slot="chat-preview-bar"
        >
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__('You are viewing #%s. Join it to write and react.', name)}
            </p>
            {onJoin && (
                <Button type="button" onClick={onJoin}>
                    <LogIn />
                    {__('Join the channel')}
                </Button>
            )}
        </div>
    );
}

/** Why the chat is read-only, said in place of the message box. */
function ReadOnlyNotice({
    chat,
    onlySends,
    pair,
}: {
    chat: Chat;
    /** Its bot only sends messages: the chat itself stays open. */
    onlySends: boolean;
    /** Who a direct chat is between. */
    pair: IDirectPair;
}) {
    const { __, __p } = useI18N();
    const { restricted } = useWorkHours();
    const reopening = useReopening();
    const reason = readOnlyReason(chat, pair);
    if (!reason && restricted.chat) {
        return (
            <Alert data-slot="chat-outside-work-hours">
                <Clock />
                <AlertTitle>
                    {__p('work-hours', 'Outside working hours')}
                </AlertTitle>
                <AlertDescription>
                    {reopening
                        ? __p(
                              'work-hours',
                              'Chats are read-only until %s.',
                              reopening,
                          )
                        : __p('work-hours', 'Chats are read-only.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!reason && onlySends) {
        return (
            <Alert data-slot="chat-bot-only-sends">
                <Info />
                <AlertTitle>{__('This bot only sends messages')}</AlertTitle>
                <AlertDescription>
                    {__(
                        'You can read and react to them, and use their buttons.',
                    )}
                </AlertDescription>
            </Alert>
        );
    }
    if (!reason) return null;
    const text: Record<NonNullable<typeof reason>, string> = {
        archived: __('This chat is archived: it can be read, not written to.'),
        bot: __(
            'The integration of this bot was removed from the workspace: this conversation is read-only until it is added again.',
        ),
        closed: __('This chat is closed: it can be read, not written to.'),
        direct: __(
            'The other person left the workspace: this conversation is read-only.',
        ),
        private: __('Private chats are turned off in this workspace.'),
        topic: __(
            'The task of this topic is completed or archived: it is read-only.',
        ),
    };
    return (
        <Alert>
            <Info />
            <AlertTitle>{__('Read-only')}</AlertTitle>
            <AlertDescription>{text[reason]}</AlertDescription>
        </Alert>
    );
}

/** A chat: its header, its messages, and its details panel. */
/**
 * The compact header: where the chat is (Home / Chats / its name), its
 * actions as small icons (said by their tooltips), and the way back to the
 * full header.
 */
function CompactHeader({
    actions,
    icon: ChatIcon,
    title,
}: {
    actions: IDashboardAction[];
    /** The chat's icon, as the menu shows it. */
    icon: React.ComponentType<{ className?: string }>;
    title: string;
}) {
    const { __, __p } = useI18N();
    const link = cn(
        'flex',
        'gap-1',
        'hover:text-foreground',
        'items-center',
        'shrink-0',
    );
    const crumbIcon = cn('shrink-0', 'size-3.5');
    return (
        <header
            className={cn(
                'backdrop-blur',
                'bg-background/95',
                'border-b',
                'flex',
                'gap-2',
                'items-center',
                'min-h-13',
                'px-4',
                'py-2',
            )}
            data-slot="chat-compact-header"
        >
            <nav
                aria-label={__('Breadcrumb')}
                className={cn('flex-1', 'min-w-0')}
            >
                <ol
                    className={cn(
                        'flex',
                        'gap-1.5',
                        'items-center',
                        'min-w-0',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    <li className={cn('shrink-0')}>
                        <Link className={link} to="/">
                            <Home className={crumbIcon} />
                            {__('Home')}
                        </Link>
                    </li>
                    <li aria-hidden className={cn('shrink-0')}>
                        /
                    </li>
                    <li className={cn('shrink-0')}>
                        <Link className={link} to="/chats">
                            <MessageCircle className={crumbIcon} />
                            {__p('navigation', 'Chats')}
                        </Link>
                    </li>
                    <li aria-hidden className={cn('shrink-0')}>
                        /
                    </li>
                    <li
                        aria-current="page"
                        className={cn(
                            'flex',
                            'gap-1',
                            'items-center',
                            'min-w-0',
                        )}
                    >
                        <ChatIcon
                            className={cn(crumbIcon, 'text-foreground')}
                        />
                        <h1
                            className={cn(
                                'font-medium',
                                'text-base',
                                'text-foreground',
                                'truncate',
                            )}
                        >
                            {title}
                        </h1>
                    </li>
                </ol>
            </nav>
            {actions.map((action, index) => {
                const Icon = action.icon;
                const label = String(action.label);
                const button = (
                    <Button
                        aria-label={label}
                        asChild={!!action.href && !action.disabled}
                        className={cn(action.className)}
                        disabled={action.disabled}
                        size="icon-sm"
                        variant="ghost"
                        onClick={action.onClick}
                    >
                        {action.href && !action.disabled ? (
                            <Link aria-label={label} to={action.href}>
                                {Icon && <Icon />}
                            </Link>
                        ) : (
                            Icon && <Icon />
                        )}
                    </Button>
                );
                return (
                    <Tooltip key={`${label}:${index}`}>
                        <TooltipTrigger asChild>
                            {/* A disabled button gets no hover: its tooltip
                                on a span. */}
                            {action.disabled ? (
                                <span tabIndex={0}>{button}</span>
                            ) : (
                                button
                            )}
                        </TooltipTrigger>
                        <TooltipContent>
                            {action.disabled && action.reason
                                ? action.reason
                                : label}
                        </TooltipContent>
                    </Tooltip>
                );
            })}
        </header>
    );
}

const ChatPage = () => {
    const { chatId } = useParams();
    const { __, __n, __p } = useI18N();
    const { chats: api, workspaces: membersApi } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { clearReaction, reactions, unread, workspaceAdmin } = useChats();
    const { getLogger } = useLogger();
    const { chat, forbidden, loading, notFound, update } = useChat(chatId);
    // Opened: the Chats menu opens it again next time.
    const shownId = chat?.id;
    const workspaceId = workspace?.id;
    React.useEffect(() => {
        if (shownId && workspaceId) saveLastChat(workspaceId, shownId);
    }, [shownId, workspaceId]);
    const privateMessage = usePrivateMessage();
    const openSettings = useOpenIntegrationSettings();
    const reveal = useReveal({
        id: chat?.id ?? '',
        visibility: chat?.visibility ?? 'closed',
    });
    const name = useChatNames(chat ? [chat] : []);
    // Offered again by the palette.
    useRecordRecent(
        chat
            ? {
                  href: `/chats/${chat.id}`,
                  id: chat.id,
                  kind: 'chat',
                  label: name(chat),
              }
            : null,
    );
    const [detailsOpen, setDetailsOpen] = React.useState(false);
    // The header, full or compact: the same choice as every page's.
    const { compact } = useHeader();
    const [pinsOpen, setPinsOpen] = React.useState(false);
    const [verifyOpen, setVerifyOpen] = React.useState(false);
    const { status: e2ee } = useE2EE();
    // Open: its new reaction is seen (and one coming now, at once).
    React.useEffect(() => {
        if (chatId && reactions.has(chatId)) clearReaction(chatId);
    }, [chatId, clearReaction, reactions]);
    // Another chat (a direct message from the members…): panels close.
    React.useEffect(() => {
        setDetailsOpen(false);
        setPinsOpen(false);
        setVerifyOpen(false);
    }, [/* effect dep */ chatId]);
    // Closed (Escape…): the focus back where it was, the message box after
    // a command.
    useReturnFocus(pinsOpen);
    useReturnFocus(detailsOpen);
    useReturnFocus(verifyOpen);
    const [params, setParams] = useSearchParams();
    const thread = params.get('thread');
    const closeThread = () =>
        setParams((p) => {
            p.delete('thread');
            return p;
        });
    const [joinError, setJoinError] = React.useState<string | null>(null);

    // Opened with nothing new but replies in a followed thread: that
    // thread, its message flashed, so the list's dot makes sense. Once per
    // opening, and not over a link to a message or a thread.
    const counts = chatId ? unread.get(chatId) : undefined;
    const toThread = React.useRef<string | undefined>(undefined);
    const muted = !chat || isMuted(chat.membership);
    React.useEffect(() => {
        if (!chatId || !counts || !chat || toThread.current === chatId) return;
        toThread.current = chatId;
        const root = counts.unread_thread;
        if (
            !root ||
            muted ||
            counts.unread > 0 ||
            counts.mentions > 0 ||
            params.has('message') ||
            params.has('thread')
        ) {
            return;
        }
        setParams(
            (p) => {
                p.set('message', root);
                p.set('thread', root);
                return p;
            },
            { replace: true },
        );
    }, [chat, chatId, counts, muted, params, setParams]);

    const { restricted } = useWorkHours();
    // Why calls can't be started or joined right now, if they can't.
    const callsClosed = useCallsClosed();
    // A read-only workspace: its chats are only read, its calls not joined.
    const { readOnly: workspaceReadOnly } = useWorkspaceState();
    const chatPermissions = useChatPermissions();
    const joinBlocked = workspaceReadOnly
        ? __('This workspace is read-only.')
        : callsClosed;
    // Calls follow their own restriction, not the chat's.
    const member = chat ? chatPermissions(chat, { workspaceAdmin }) : null;
    const can = chat
        ? chatPermissions(chat, {
              outsideWorkHours: restricted.chat,
              workspaceAdmin,
          })
        : null;
    // A preview: the channel's events come live, as for members.
    const { onConnected, watchChat } = useRealtime();
    const previewing = can?.preview ? chat?.id : undefined;
    React.useEffect(
        () => (previewing ? watchChat(previewing) : undefined),
        [previewing, watchChat],
    );
    // Waiting to be added to a private chat (no conversation to show, so
    // nothing else watches it): its group may be this device's to start,
    // when restarted with nobody active.
    const { watch: watchPrivate } = usePrivateChats();
    const waiting =
        chat?.visibility === 'private' && chat.membership?.pending
            ? chat
            : undefined;
    React.useEffect(
        () => (waiting ? watchPrivate(waiting) : undefined),
        // The chat once, and again as its group changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [
            waiting?.id,
            waiting?.mls_epoch,
            waiting?.mls_generation,
            watchPrivate,
        ],
    );
    const peer = chat?.kind === 'direct' ? directPeer(chat) : undefined;
    // A direct chat with a bot: not encrypted (closed), no call, no
    // identity to check; its bot may not answer.
    const botChat = chat?.kind === 'direct' && chat.visibility !== 'private';
    const { member: peerMember } = useMember(
        membersApi,
        workspaceId ?? '',
        botChat ? peer : undefined,
    );
    // It only sends messages: read and react, nothing more.
    const onlySends = botChat && !!peerMember && botOnlySends(peerMember);
    const botSilent =
        botChat &&
        !!peerMember &&
        isBot(peerMember) &&
        // Known as removed in an open chat: added again, not read yet.
        !onlySends &&
        !canMessageBot(peerMember);
    // Closed: its integration was removed, whatever is known of the bot,
    // unless the reader is the one who left.
    const { member: reader } = useMember(
        membersApi,
        workspaceId ?? '',
        botChat && chat.state === 'closed' ? user?.id : undefined,
    );
    const pair: IDirectPair = {
        bot: botChat && (!peerMember || isBot(peerMember)),
        readerLeft: !!reader?.removed,
    };
    // With oneself: notes, no calls nor identity to verify.
    const self = !!chat && isSelfChat(chat);
    const calls = useCalls();
    const ongoingCall = chat ? calls.ongoing.get(chat.id) : undefined;
    const inCall = !!chat && calls.active?.chatId === chat.id;
    // Opened: is a call going on?
    const refreshCall = calls.refresh;
    React.useEffect(() => {
        if (chatId) refreshCall(chatId);
    }, [chatId, refreshCall]);
    // One may have started while away: its events never come again.
    React.useEffect(
        () =>
            onConnected(({ reconnected }) => {
                if (reconnected && chatId) refreshCall(chatId);
            }),
        [chatId, onConnected, refreshCall],
    );
    // Its bot came or went: what the user may do with it is read (the
    // events don't say).
    const ongoingBots = callBots(ongoingCall);
    const botIds = ongoingBots.map((b) => b.id).join(' ');
    React.useEffect(() => {
        if (chatId && botIds && !inCall) refreshCall(chatId);
    }, [botIds, chatId, inCall, refreshCall]);
    const { remove: removeBot } = useCallBotActions();
    const startCall = (kind: 'audio' | 'video') => {
        if (!chat) return;
        setJoinError(null);
        calls
            .join(chat.id, kind)
            .catch((err: unknown) =>
                setJoinError(
                    getServiceError(err)?.message ??
                        __('The call could not be joined.'),
                ),
            );
    };
    const peerPresence = usePresence(peer ? [peer] : [])[peer ?? ''];
    const peerStatus = peerPresence?.status;
    // Their identity, as the user checked it (encryption set up here).
    const [verifyRound, setVerifyRound] = React.useState(0);
    const safety = useSafetyCode(
        e2ee === 'ready' && !botChat ? peer : undefined,
        verifyRound,
    );
    const verification =
        safety.loading || safety.missing
            ? null
            : safety.lapsed
              ? __('Their identity changed')
              : safety.verified
                ? __('Verified')
                : __('Not verified');
    const presenceLabel = peerStatus
        ? {
              away: peerPresence?.auto ? __('Away (inactive)') : __('Away'),
              dnd: __('Do not disturb'),
              offline: __('Offline'),
              online: __('Online'),
          }[peerStatus]
        : null;

    const join = () => {
        if (!chat || !workspace) return;
        setJoinError(null);
        api.chatsIdJoinPost(workspace.id, chat.id)
            .then((res) => update(res.data as Chat))
            .catch((err: unknown) => {
                getLogger('@busypeople/app/pages/workspace/chats:join').debug(
                    'failed to join a chat',
                    { chat: chat.id, ...describeError(err) },
                );
                setJoinError(
                    getServiceError(err)?.message ??
                        __('Failed to join the chat.'),
                );
            });
    };

    const navigate = useNavigate();
    /** Says why calls can't be made, or starts or joins one. */
    const callCommand = (kind: 'audio' | 'video') => () => {
        if (callsClosed) toast.error(callsClosed);
        else startCall(ongoingCall?.kind ?? kind);
    };
    // `?call=audio|video` (the palette's "Start a call"): started once
    // the chat is there, then left out of the address.
    const callAsked = params.get('call');
    const callStarted = React.useRef<null | string>(null);
    React.useEffect(() => {
        if (
            (callAsked !== 'audio' && callAsked !== 'video') ||
            !chat ||
            !member ||
            callStarted.current === chat.id
        ) {
            return;
        }
        callStarted.current = chat.id;
        setParams(
            (p) => {
                p.delete('call');
                return p;
            },
            { replace: true },
        );
        // No calls with a bot, as in the header.
        if (!member.write || self || inCall || botChat) return;
        callCommand(callAsked)();
        // Once per chat, when it is known.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [callAsked, chat?.id, member]);
    // The header's actions, as `/` commands of the message box: only
    // those the user can do here.
    const actionCommands: IChatCommand[] = chat
        ? [
              ...(member?.write && !inCall && !self && !botChat
                  ? ongoingCall
                      ? [
                            {
                                description: __('Joins the call in progress.'),
                                name: 'join-call',
                                run: callCommand(ongoingCall.kind),
                                usage: '/join-call',
                            },
                        ]
                      : [
                            {
                                description: __('Starts a call.'),
                                name: 'call',
                                run: callCommand('audio'),
                                usage: '/call',
                            },
                            {
                                description: __('Starts a video call.'),
                                name: 'video',
                                run: callCommand('video'),
                                usage: '/video',
                            },
                        ]
                  : []),
              ...(can?.read
                  ? [
                        {
                            description: __('Shows the pinned messages.'),
                            name: 'pinned',
                            run: () => setPinsOpen(true),
                            usage: '/pinned',
                        },
                    ]
                  : []),
              ...(peer && !self && !botChat && e2ee === 'ready'
                  ? [
                        {
                            description: __(
                                'Compares safety codes, to check who they are.',
                            ),
                            name: 'verify',
                            run: () => setVerifyOpen(true),
                            usage: '/verify',
                        },
                    ]
                  : []),
              ...(self
                  ? []
                  : [
                        {
                            description: __(
                                'Shows the chat’s details, members and settings.',
                            ),
                            name: 'details',
                            run: () => setDetailsOpen(true),
                            usage: '/details',
                        },
                    ]),
              ...(chat.kind === 'topic' &&
              chat.subject_type === 'task' &&
              chat.subject_number
                  ? [
                        {
                            description: __(
                                'Opens the task #%d.',
                                chat.subject_number,
                            ),
                            name: 'task',
                            run: () =>
                                void navigate(`/tasks/${chat.subject_number}`),
                            usage: '/task',
                        },
                    ]
                  : []),
          ]
        : [];

    const headerActions: IDashboardAction[] = chat
        ? [
              // A task's topic: the task, by its number.
              ...(chat.kind === 'topic' &&
              chat.subject_type === 'task' &&
              chat.subject_number
                  ? [
                        {
                            href: `/tasks/${chat.subject_number}`,
                            icon: SquareArrowOutUpRight,
                            label: __('Open the task #%d', chat.subject_number),
                        },
                    ]
                  : []),
              ...(can?.join
                  ? [{ icon: LogIn, label: __('Join'), onClick: join }]
                  : []),
              // Calls: start one, or join the one going on (banner).
              ...(member?.write && !ongoingCall && !inCall && !self && !botChat
                  ? [
                        {
                            disabled: !!callsClosed,
                            icon: Phone,
                            label: __('Call'),
                            onClick: () => startCall('audio'),
                            reason: callsClosed,
                        },
                        {
                            disabled: !!callsClosed,
                            icon: Video,
                            label: __('Video call'),
                            onClick: () => startCall('video'),
                            reason: callsClosed,
                        },
                    ]
                  : []),
              ...(can?.read
                  ? [
                        {
                            icon: Pin,
                            label: __('Pinned messages'),
                            onClick: () => setPinsOpen(true),
                        },
                    ]
                  : []),
              // A direct chat: compare safety codes with them.
              ...(peer && !self && !botChat && e2ee === 'ready'
                  ? [
                        {
                            icon: ShieldCheck,
                            label: __('Verify their identity'),
                            onClick: () => setVerifyOpen(true),
                        },
                    ]
                  : []),
              // Notes to self: nothing to detail.
              ...(self
                  ? []
                  : [
                        {
                            icon: Info,
                            label: __('Details'),
                            onClick: () => setDetailsOpen(true),
                        },
                    ]),
          ]
        : [];
    // The same quiet button as the other pages' headers.
    const compactToggle = useCompactToggle();
    // As the menu shows it: by kind, a direct chat's peer's presence.
    const shownIcon = chat ? chatIcon(chat, peer) : undefined;

    useDashboardPage({
        actions: compact ? [] : [...headerActions, compactToggle],
        // Compact: the page draws a slim bar of its own, its name only.
        bare: compact && !!chat && !forbidden && !notFound,
        breadcrumb: [
            { href: '/', icon: Home, label: __('Home') },
            {
                href: '/chats',
                icon: MessageCircle,
                label: __p('navigation', 'Chats'),
            },
            chat ? { icon: shownIcon, label: name(chat) } : { label: '…' },
        ],
        description: chat
            ? [
                  chat.description,
                  // A direct chat: the other person's presence instead, and
                  // whether the user verified who they are.
                  self
                      ? __('Notes to self')
                      : botChat
                        ? // So nobody takes it for an encrypted one.
                          __('Not end-to-end encrypted')
                        : chat.kind === 'direct'
                          ? presenceLabel
                          : __n(
                                '%d member',
                                '%d members',
                                chat.members_count,
                                chat.members_count,
                            ),
                  chat.kind === 'direct' && !self && !botChat
                      ? verification
                      : null,
              ]
                  .filter(Boolean)
                  .join(' · ')
            : null,
        title: chat ? name(chat) : '',
    });

    if (forbidden) {
        return (
            <Alert>
                <AlertTitle>{__('This chat is not available')}</AlertTitle>
                <AlertDescription>
                    {privateMessage('disabled')}
                </AlertDescription>
            </Alert>
        );
    }
    if (notFound) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Chat not found')}</AlertTitle>
                <AlertDescription>
                    {__(
                        'It may have been deleted, or you are not a member of it.',
                    )}
                </AlertDescription>
            </Alert>
        );
    }
    if (loading || !chat || !can) {
        return <Skeleton className={cn('h-32', 'w-full')} />;
    }

    // In place of the message box when it can't be written to.
    const readOnly = workspaceReadOnly ? (
        <ReadOnlyNote />
    ) : can.preview ? (
        <PreviewBar name={name(chat)} onJoin={can.join ? join : undefined} />
    ) : (
        <ReadOnlyNotice chat={chat} onlySends={onlySends} pair={pair} />
    );

    return (
        <div className={cn('flex', 'flex-1', 'flex-col', 'min-h-0')}>
            {compact && (
                <CompactHeader
                    actions={[...headerActions, compactToggle]}
                    icon={chatIcon(chat, peer)}
                    title={name(chat)}
                />
            )}
            <div
                className={cn(
                    'flex',
                    'flex-1',
                    'flex-col',
                    'gap-4',
                    'min-h-0',
                    // Bare: the page's own padding.
                    compact && 'p-4',
                )}
            >
                {ongoingCall && !inCall && can?.read && !can.preview && (
                    <Alert>
                        <Phone />
                        <AlertDescription
                            className={cn(
                                'flex',
                                'flex-wrap',
                                'gap-2',
                                'items-center',
                            )}
                        >
                            <span className={cn('flex-1')}>
                                {[
                                    ongoingCall.kind === 'video'
                                        ? __('Video call in progress')
                                        : __('Call in progress'),
                                    __n(
                                        '%d person',
                                        '%d people',
                                        callPeople(ongoingCall).length,
                                        callPeople(ongoingCall).length,
                                    ),
                                    chat.visibility === 'private'
                                        ? __('not end-to-end encrypted')
                                        : null,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </span>
                            <span title={joinBlocked}>
                                <Button
                                    disabled={!!joinBlocked}
                                    size="sm"
                                    type="button"
                                    onClick={() => startCall(ongoingCall.kind)}
                                >
                                    {__('Join')}
                                </Button>
                            </span>
                            <CallBotLines
                                bots={ongoingBots}
                                onRemove={
                                    ongoingCall.can_remove_bot
                                        ? (bot) =>
                                              void removeBot(
                                                  { chatId: chat.id },
                                                  ongoingCall.id,
                                                  bot,
                                              )
                                        : undefined
                                }
                            />
                        </AlertDescription>
                    </Alert>
                )}
                {joinError && (
                    <Alert variant="destructive">
                        <AlertDescription>{joinError}</AlertDescription>
                    </Alert>
                )}
                {botSilent && chat.state === 'open' && (
                    <Alert data-slot="chat-bot-silent" variant="warning">
                        <Info />
                        <AlertDescription>
                            {__('This bot isn’t answering right now.')}
                        </AlertDescription>
                    </Alert>
                )}
                <VerifyDialog
                    peer={verifyOpen && peer ? peer : null}
                    onOpenChange={(open) => {
                        setVerifyOpen(open);
                        // Marked or unmarked there: read it again here.
                        if (!open) setVerifyRound((r) => r + 1);
                    }}
                />
                {can.join && can.recorded && chat.visibility !== 'public' && (
                    <Alert variant="warning">
                        <Info />
                        <AlertDescription>
                            {__(
                                'Joining a chat you are not invited to is recorded in the workspace admin log.',
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                {chat.membership?.pending && (
                    <Alert>
                        <Info />
                        <AlertDescription>
                            {chat.visibility === 'private'
                                ? __(
                                      'This chat is end-to-end encrypted: waiting for another member’s device to add yours, which happens when one of them is online.',
                                  )
                                : __(
                                      'Waiting for an admin to add you to this chat.',
                                  )}
                        </AlertDescription>
                    </Alert>
                )}
                {can.read ? (
                    <div className={cn('flex', 'flex-1', 'gap-4', 'min-h-0')}>
                        <div
                            className={cn(
                                'flex',
                                'flex-1',
                                'flex-col',
                                'min-h-0',
                                'min-w-0',
                            )}
                            data-slot="chat-main"
                        >
                            {/* A fresh conversation per chat: no message, draft or
                        edit carries over to the next one. */}
                            <Conversation
                                actions={actionCommands}
                                botOnlySends={onlySends}
                                can={can}
                                chat={chat}
                                disabled={botSilent}
                                key={chat.id}
                                readOnly={readOnly}
                            />
                        </div>
                        {thread && (
                            // Next to the chat on wide screens, over it on
                            // small ones.
                            <aside
                                aria-label={__('Thread')}
                                className={cn(
                                    'bg-background',
                                    'fixed',
                                    'flex',
                                    'flex-col',
                                    'gap-2',
                                    'inset-0',
                                    'lg:border-l',
                                    'lg:inset-auto',
                                    'lg:p-0',
                                    'lg:pl-4',
                                    'lg:static',
                                    'lg:w-md',
                                    'lg:z-auto',
                                    'p-4',
                                    'z-40',
                                )}
                                data-slot="chat-thread-panel"
                                onKeyDown={(e) => {
                                    // Escape (not taken by a menu or a picker
                                    // in it): closed, back to the chat's box.
                                    if (
                                        e.key !== 'Escape' ||
                                        e.defaultPrevented
                                    )
                                        return;
                                    e.preventDefault();
                                    closeThread();
                                    requestAnimationFrame(() =>
                                        document
                                            .querySelector<HTMLElement>(
                                                '[data-slot="chat-main"] [data-slot="chat-composer-input"]',
                                            )
                                            ?.focus(),
                                    );
                                }}
                            >
                                <div
                                    className={cn(
                                        'flex',
                                        'items-center',
                                        'justify-between',
                                    )}
                                >
                                    <h2 className={cn('font-semibold')}>
                                        {__('Thread')}
                                    </h2>
                                    <Button
                                        aria-label={__('Close the thread')}
                                        size="icon-sm"
                                        title={__('Close the thread')}
                                        variant="ghost"
                                        onClick={closeThread}
                                    >
                                        <X />
                                    </Button>
                                </div>
                                <Conversation
                                    actions={actionCommands}
                                    botOnlySends={onlySends}
                                    can={can}
                                    chat={chat}
                                    disabled={botSilent}
                                    key={`${chat.id}:${thread}`}
                                    readOnly={readOnly}
                                    thread={thread}
                                />
                            </aside>
                        )}
                    </div>
                ) : (
                    !chat.membership?.pending && (
                        <div
                            className={cn(
                                'border',
                                'border-dashed',
                                'flex',
                                'flex-col',
                                'gap-2',
                                'items-center',
                                'p-10',
                                'rounded-lg',
                                'text-center',
                                'text-muted-foreground',
                            )}
                        >
                            <MessagesSquare className={cn('size-8')} />
                            <p className={cn('text-sm')}>
                                {__('Join this chat to read its messages.')}
                            </p>
                        </div>
                    )
                )}
                {can.read && (
                    <ChatPins
                        canAct={can.write}
                        canUnpin={can.write}
                        chatId={chat.id}
                        open={pinsOpen}
                        reveal={reveal}
                        onOpen={(id) => setParams({ message: id })}
                        onOpenChange={setPinsOpen}
                        onSettings={openSettings}
                    />
                )}
                <ChatDetails
                    chat={chat}
                    open={detailsOpen}
                    onChange={update}
                    onOpenChange={setDetailsOpen}
                />
            </div>
        </div>
    );
};

/** The page, unless chats are off in this workspace. */
const GatedChatPage = () => (
    <ChatsGate>
        <ChatPage />
    </ChatsGate>
);

export default GatedChatPage;
