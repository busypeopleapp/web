import React from 'react';

import {
    isSameEventCall,
    readEventCallChange,
} from '@busypeople/lib/calendars/event-call';
import { readBotLeft } from '@busypeople/lib/chats/call-bots';
import { applyCallEvent, shouldRing } from '@busypeople/lib/chats/calls';
import type { IChatEvent } from '@busypeople/lib/chats/sync';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceErrorCode,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import type {
    CallsrestCallAccessOutput as CallAccess,
    CallsrestCallOutput as Call,
    ChatsChatOutput as Chat,
} from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import CallsContext, {
    type CallKind,
    type IActiveCall,
    type IBotInvitation,
    type ICallElsewhere,
    type ICallPlace,
    type ICallRinging,
    type ICallsValue,
    type IEventCall,
} from '@busypeople/ui/hooks/calls/context';
import useAnswerBlocked from '@busypeople/ui/hooks/calls/use-answer-blocked';
import useCallSession, {
    type ICallTransport,
} from '@busypeople/ui/hooks/calls/use-session';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberDisplayName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useStorageScope from '@busypeople/ui/hooks/storage/use-scope';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { callRefusal } from '@busypeople/ui/lib/call-notices';
import { playRingtone } from '@busypeople/ui/lib/ringtone';

/** The tab title blinks this often while a call rings. */
const BLINK_MS = 1_000;

/**
 * How long telling the platform of a call ringing waits for the caller's
 * name, as a chat's notification waits for its names.
 */
const NAMES_WAIT = 3_000;

/** Where this tab keeps the call it is in, for a reload. */
const CALL_KEY = 'busypeople-call';

/**
 * An event's call ended: the media server says why, unless it's slower
 * than this (or there is none).
 */
const ENDED_GRACE_MS = 3_000;

/** Where a call belongs: its chat, or its calendar event. */
type CallPlace = { chatId: string; event?: undefined } | { event: IEventCall };

interface ICallsProviderProps extends React.PropsWithChildren {
    /**
     * A chat's name, as the chat list shows it, for the platform told of
     * a call ringing (see `ringing`). Its own name by default.
     */
    chatName?: (chat: Chat) => string;
    /**
     * Runs the calls somewhere else than this page (the desktop's call
     * window): joining, starting and answering go there, no device opened
     * here. Absent: they run here.
     */
    openCall?: (call: ICallElsewhere) => void;
    /**
     * Whether calls ring here: `false`, no ringtone, no blinking title, and
     * `incoming` stays null (the desktop's call window: they ring in its
     * main window).
     *
     * @defaultValue true
     */
    ring?: boolean;
    /**
     * Told when a call starts ringing for the user here (another call
     * replacing it too), and with `null` once none rings any more
     * (answered, declined, dismissed, ended, answered on another device,
     * or this provider gone): the desktop brings its window forward so the
     * incoming-call dialog is seen, and shows a notification of the
     * system that answers or declines it. Worded as the dialog words it
     * (see `ICallRinging`): told once the caller's name is known, or
     * after a few seconds with what is known. Once per call, never at
     * mount while nothing rings. Never told with `ring={false}`, where
     * nothing rings. Absent: nobody is told.
     */
    ringing?: (call: ICallRinging | null) => void;
}

/** A chat's current call, as the server says: none, or unknown (failed). */
type CurrentCall = Call | null | undefined;

const ownName = (chat: Chat) => chat.name ?? '';

/**
 * Calls of the workspace's chats (§8 of the chats contract): the ones
 * going on, the one ringing for the user (with a ringtone and a blinking
 * tab title), and the one this tab is in (see `useCallSession`), a chat's
 * or a calendar event's.
 */
export default function CallsProvider({
    chatName = ownName,
    children,
    openCall,
    ring = true,
    ringing,
}: ICallsProviderProps) {
    const {
        calendars: calendarsAPI,
        chats: api,
        workspaces: workspacesAPI,
    } = useAPI();
    const { chats } = useChats();
    const memberDisplayName = useMemberDisplayName();
    const { user } = useAuth();
    const { workspace } = useWorkspace();
    const { onConnected, subscribe } = useRealtime();
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const logger = React.useMemo(
        () => getLogger('@busypeople/ui/hooks/calls'),
        [getLogger],
    );
    const me = user?.id;
    const workspaceId = workspace?.id;
    // The tab's storage: shared by every workspace's tree on one origin.
    const scope = useStorageScope();

    const [ongoing, setOngoing] = React.useState<ReadonlyMap<string, Call>>(
        new Map(),
    );
    const [incoming, setIncoming] = React.useState<Call | null>(null);
    // Calls the user dismissed here: they ring no more.
    const dismissed = React.useRef(new Set<string>());

    /** A call as the API gives it now; `null`: over, or another one. */
    const readCall = React.useCallback(
        async (place: ICallPlace, callId: string): Promise<Call | null> => {
            if (!workspaceId) throw new Error('no workspace');
            const call = place.event
                ? (
                      await calendarsAPI.calendarsEventsIdCallGet(
                          workspaceId,
                          place.event.event,
                          place.event.occurrence,
                      )
                  ).data.call
                : (await api.chatsIdCallsCurrentGet(workspaceId, place.chatId))
                      .data;
            return call?.id === callId ? call : null;
        },
        [api, calendarsAPI, workspaceId],
    );

    // The call this tab is in, through its chat's or its event's routes.
    const transport = React.useMemo<ICallTransport<CallPlace>>(
        () => ({
            bots: {
                answer: async (place, callId, bot, answer) => {
                    if (!workspaceId) throw new Error('no workspace');
                    if (place.event) {
                        return (
                            await calendarsAPI.calendarsEventsIdCallBotsBotConsentPut(
                                workspaceId,
                                place.event.event,
                                bot,
                                { answer },
                                place.event.occurrence,
                            )
                        ).data;
                    }
                    return (
                        await api.chatsIdCallsCallIdBotsBotConsentPut(
                            workspaceId,
                            place.chatId,
                            callId,
                            bot,
                            { answer },
                        )
                    ).data;
                },
                consents: async (place, callId) => {
                    if (!workspaceId) throw new Error('no workspace');
                    if (place.event) {
                        return (
                            await calendarsAPI.calendarsEventsIdCallConsentGet(
                                workspaceId,
                                place.event.event,
                                place.event.occurrence,
                            )
                        ).data.list;
                    }
                    return (
                        await api.chatsIdCallsCallIdConsentGet(
                            workspaceId,
                            place.chatId,
                            callId,
                        )
                    ).data.list;
                },
                isGone: (err) => getServiceErrorCode(err) === 'ConsentBotGone',
                read: readCall,
            },
            end: async (place, callId) => {
                if (!workspaceId) return;
                if (place.event) {
                    await calendarsAPI.calendarsEventsIdCallEndPost(
                        workspaceId,
                        place.event.event,
                        place.event.occurrence,
                    );
                    return;
                }
                await api.chatsIdCallsCallIdEndPost(
                    workspaceId,
                    place.chatId,
                    callId,
                );
            },
            join: async (place, callId, device) => {
                if (!workspaceId) throw new Error('no workspace');
                if (place.event) {
                    return (
                        await calendarsAPI.calendarsEventsIdCallJoinPost(
                            workspaceId,
                            place.event.event,
                            { device },
                            place.event.occurrence,
                        )
                    ).data;
                }
                return (
                    await api.chatsIdCallsCallIdJoinPost(
                        workspaceId,
                        place.chatId,
                        callId,
                        { device },
                    )
                ).data;
            },
            leave: async (place, callId, device) => {
                if (!workspaceId) return;
                if (place.event) {
                    await calendarsAPI.calendarsEventsIdCallLeavePost(
                        workspaceId,
                        place.event.event,
                        { device },
                        place.event.occurrence,
                    );
                    return;
                }
                await api.chatsIdCallsCallIdLeavePost(
                    workspaceId,
                    place.chatId,
                    callId,
                    { device },
                );
            },
        }),
        [api, calendarsAPI, readCall, workspaceId],
    );
    const onEnter = React.useCallback((place: CallPlace, call: Call) => {
        if (place.event) return;
        setOngoing((calls) =>
            applyCallEvent(calls, place.chatId, {
                data: call,
                type: 'call.updated',
            }),
        );
    }, []);
    const {
        active: inSession,
        answerBot,
        backgroundsSupported,
        cancelSetup,
        clearBotLeft,
        clearNotice,
        confirmSetup,
        current,
        device,
        discard,
        end,
        enter,
        leave,
        notice,
        notificationsVolume,
        pin,
        prepare,
        say,
        screenSharing,
        setBackground,
        setCentered,
        setDevice,
        setup,
        setVolume,
        toggleCamera,
        toggleMicrophone,
        toggleScreen,
        update,
        volumes,
    } = useCallSession<CallPlace>({
        me,
        onEnter,
        ready: !!workspaceId && !!me,
        storageKey: scope ? `${scope}:${CALL_KEY}` : CALL_KEY,
        transport,
    });
    const active = React.useMemo<IActiveCall | null>(
        () => inSession && { ...inSession, ...inSession.target },
        [inSession],
    );

    // Follows the calls of every chat of the workspace.
    React.useEffect(() => {
        if (!workspaceId || !me) return;
        return subscribe((frame) => {
            if (
                frame.type !== 'chat.event' ||
                frame.workspace !== workspaceId ||
                !frame.chat
            ) {
                return;
            }
            const event = frame.data as IChatEvent<Call>;
            if (!event.type.startsWith('call.')) return;
            const chatId = frame.chat;
            setOngoing((calls) => applyCallEvent(calls, chatId, event));
            const call = event.data;
            if (event.type === 'call.declined' || !call?.id) return;
            // Rings while it should, here; stops otherwise.
            const rings =
                ring &&
                shouldRing(call, me) &&
                !dismissed.current.has(call.id) &&
                current()?.call.id !== call.id;
            setIncoming((known) =>
                rings ? (known ?? call) : known?.id === call.id ? null : known,
            );
            update(
                call,
                !!call.ended_at || event.type === 'call.ended',
                readBotLeft(call),
            );
        });
    }, [current, me, ring, subscribe, update, workspaceId]);

    // Follows the event's call this tab is in: identifiers only, so who is
    // in it is read again.
    React.useEffect(() => {
        if (!workspaceId) return;
        const timers = new Set<ReturnType<typeof setTimeout>>();
        const off = subscribe((frame) => {
            if (
                frame.type !== 'calendar.event' ||
                frame.workspace !== workspaceId
            ) {
                return;
            }
            const change = readEventCallChange(frame.data);
            const mine = current();
            const event = mine?.target.event;
            if (!mine || !event || change?.call !== mine.call.id) return;
            if (change.ended) {
                // Why comes from the media server; gone anyway after a bit.
                const timer = setTimeout(() => {
                    timers.delete(timer);
                    const still = current();
                    if (still?.call.id !== change.call) return;
                    update({ ...still.call, end_reason: 'admin' }, true);
                }, ENDED_GRACE_MS);
                timers.add(timer);
                return;
            }
            calendarsAPI
                .calendarsEventsIdCallGet(
                    workspaceId,
                    event.event,
                    event.occurrence,
                )
                .then(({ data }) => {
                    if (data.call) {
                        update(data.call, false, change.botLeft);
                    }
                })
                .catch((err: unknown) =>
                    logger.debug(
                        'could not read the call of an event',
                        describeError(err),
                    ),
                );
        });
        return () => {
            off();
            timers.forEach(clearTimeout);
        };
    }, [calendarsAPI, current, logger, subscribe, update, workspaceId]);

    /** Keeps a call as the API just gave it, wherever it's shown. */
    const keep = React.useCallback(
        (place: ICallPlace, call: Call) => {
            const { chatId } = place;
            if (chatId && !call.ended_at) {
                setOngoing((calls) =>
                    applyCallEvent(calls, chatId, {
                        data: call,
                        type: 'call.updated',
                    }),
                );
            }
            update(call, false);
        },
        [update],
    );

    const inviteBot = React.useCallback(
        async (
            place: ICallPlace,
            callId: string,
            { bot, project }: IBotInvitation,
        ) => {
            if (!workspaceId) throw new Error('no workspace');
            const input = project ? { bot, project } : { bot };
            const { data } = place.event
                ? await calendarsAPI.calendarsEventsIdCallBotsPost(
                      workspaceId,
                      place.event.event,
                      input,
                      place.event.occurrence,
                  )
                : await api.chatsIdCallsCallIdBotsPost(
                      workspaceId,
                      place.chatId,
                      callId,
                      input,
                  );
            keep(place, data.call);
            return { projectHidden: data.project_hidden };
        },
        [api, calendarsAPI, keep, workspaceId],
    );

    const removeBot = React.useCallback(
        async (place: ICallPlace, callId: string, bot: string) => {
            if (!workspaceId) throw new Error('no workspace');
            try {
                await (place.event
                    ? calendarsAPI.calendarsEventsIdCallBotsBotDelete(
                          workspaceId,
                          place.event.event,
                          bot,
                          place.event.occurrence,
                      )
                    : api.chatsIdCallsCallIdBotsBotDelete(
                          workspaceId,
                          place.chatId,
                          callId,
                          bot,
                      ));
            } catch (err) {
                // Gone already: as asked.
                if (!isNotFoundError(err)) throw err;
            }
            // Read again: what the user may do now isn't in the events.
            try {
                const call = await readCall(place, callId);
                if (call) keep(place, call);
            } catch (err) {
                logger.debug(
                    'could not read a call whose bot was removed',
                    describeError(err),
                );
            }
        },
        [api, calendarsAPI, keep, logger, readCall, workspaceId],
    );

    // Ringing: the ringtone and a blinking tab title (in a page: a platform
    // without one, React Native, has no title to blink).
    React.useEffect(() => {
        if (!incoming) return;
        const stop = playRingtone(notificationsVolume());
        if (typeof document === 'undefined') return stop;
        const title = document.title;
        let on = false;
        const timer = setInterval(() => {
            on = !on;
            document.title = on ? `📞 ${__('Incoming call')}` : title;
        }, BLINK_MS);
        return () => {
            stop();
            clearInterval(timer);
            document.title = title;
        };
    }, [__, incoming, notificationsVolume]);

    /** Reads a chat's current call, and keeps it in `ongoing`. */
    const readCurrent = React.useCallback(
        async (chatId: string): Promise<CurrentCall> => {
            if (!workspaceId) return undefined;
            const none = () => {
                setOngoing((calls) =>
                    applyCallEvent(calls, chatId, { type: 'call.ended' }),
                );
                return null;
            };
            try {
                const res = await api.chatsIdCallsCurrentGet(
                    workspaceId,
                    chatId,
                );
                // `204`: no call going on.
                if (res.status === 204 || !res.data?.id) return none();
                setOngoing((calls) =>
                    applyCallEvent(calls, chatId, {
                        data: res.data,
                        type: 'call.updated',
                    }),
                );
                return res.data;
            } catch (err) {
                // Not found (an older server's "none"); other failures
                // leave what is known.
                if (
                    (err as { response?: { status?: number } } | null)?.response
                        ?.status === 404
                ) {
                    return none();
                }
                logger.debug(
                    'could not read the current call',
                    describeError(err),
                );
                return undefined;
            }
        },
        [api, logger, workspaceId],
    );

    const refresh = React.useCallback(
        (chatId: string) => void readCurrent(chatId),
        [readCurrent],
    );

    // Back after a cut: a chat's call events never come again. The calls
    // known are read again: over meanwhile, they go and ring no more.
    const catchUp = React.useRef<() => void>(() => undefined);
    // With the render itself: a call just shown is known at once.
    React.useLayoutEffect(() => {
        catchUp.current = () => {
            const known = new Set(ongoing.keys());
            if (incoming?.chat) known.add(incoming.chat);
            for (const chatId of known) {
                void readCurrent(chatId).then((call) => {
                    // Unknown: left as it is.
                    if (call === undefined) return;
                    setIncoming((ringing) =>
                        ringing?.chat === chatId &&
                        (ringing.id !== call?.id ||
                            !me ||
                            !shouldRing(call, me))
                            ? null
                            : ringing,
                    );
                    // The one the user is in; its end comes from the media
                    // server.
                    if (call) update(call, false);
                });
            }
        };
    });
    React.useEffect(
        () =>
            onConnected(({ reconnected }) => {
                if (reconnected) catchUp.current();
            }),
        [onConnected],
    );

    const join = React.useCallback(
        async (chatId: string, kind: CallKind) => {
            if (!workspaceId) return;
            // Run elsewhere: nothing opened here.
            if (openCall) {
                openCall({ chat: chatId, kind });
                return;
            }
            if (current()) await leave();
            // Unknown here (a fresh page: the desktop's call window): read,
            // so the one going on is joined rather than another started.
            // Can't tell: started, as the server decides.
            const going =
                ongoing.get(chatId) ?? (await readCurrent(chatId)) ?? null;
            if (going) {
                // Joined: it rings no more here (the others' devices stop
                // once the server has the user in it).
                dismissed.current.add(going.id);
                setIncoming((known) => (known?.id === going.id ? null : known));
            }
            const callKind = going?.kind ?? kind;
            // The choices first: nobody rings while the user picks.
            const prepared = await prepare(callKind, true);
            if (!prepared) return;
            let access: CallAccess;
            try {
                access = going
                    ? (
                          await api.chatsIdCallsCallIdJoinPost(
                              workspaceId,
                              chatId,
                              going.id,
                              { device },
                          )
                      ).data
                    : (
                          await api.chatsIdCallsPost(workspaceId, chatId, {
                              device,
                              kind,
                          })
                      ).data;
            } catch (err) {
                discard();
                // These said clearly; the caller shows other failures.
                const refusal = callRefusal(err);
                if (refusal.kind !== 'refused') {
                    say(refusal);
                    return;
                }
                throw err;
            }
            setIncoming((known) => (known?.chat === chatId ? null : known));
            enter({ chatId }, callKind, access, prepared);
        },
        [
            api,
            current,
            device,
            discard,
            enter,
            leave,
            ongoing,
            openCall,
            prepare,
            readCurrent,
            say,
            workspaceId,
        ],
    );

    const joinEvent = React.useCallback(
        async (event: IEventCall, kind: CallKind) => {
            if (!workspaceId) return;
            // Run elsewhere: nothing opened here.
            if (openCall) {
                openCall({ event, kind });
                return;
            }
            const known = current()?.target.event;
            // In it already.
            if (known && isSameEventCall(known, event)) return;
            // Out of it here, whatever the server answers.
            if (current()) await leave().catch(() => undefined);
            const prepared = await prepare(kind, true);
            if (!prepared) return;
            try {
                // Starts it, or joins the one going on.
                const access = (
                    await calendarsAPI.calendarsEventsIdCallPost(
                        workspaceId,
                        event.event,
                        { device, kind },
                        event.occurrence,
                    )
                ).data;
                enter({ event }, kind, access, prepared);
            } catch (err) {
                discard();
                say(callRefusal(err));
            }
        },
        [
            calendarsAPI,
            current,
            device,
            discard,
            enter,
            leave,
            openCall,
            prepare,
            say,
            workspaceId,
        ],
    );

    const answer = React.useCallback(
        async (kind: CallKind) => {
            const call = incoming;
            // Only a chat's calls ring.
            const chatId = call?.chat;
            if (!chatId || !workspaceId) return;
            setIncoming(null);
            // Answered elsewhere: it rings no more here.
            if (openCall) {
                dismissed.current.add(call.id);
                openCall({ answer: call.id, chat: chatId, kind });
                return;
            }
            if (current()) await leave();
            const prepared = await prepare(kind, true);
            // Given up while choosing: it rings no more here.
            if (!prepared) {
                dismissed.current.add(call.id);
                return;
            }
            let access: CallAccess;
            try {
                access = (
                    await api.chatsIdCallsCallIdJoinPost(
                        workspaceId,
                        chatId,
                        call.id,
                        { device },
                    )
                ).data;
            } catch (err) {
                discard();
                // Said here: nobody else shows why answering failed.
                say(callRefusal(err));
                return;
            }
            enter({ chatId }, kind, access, prepared);
        },
        [
            api,
            current,
            device,
            discard,
            enter,
            incoming,
            leave,
            openCall,
            prepare,
            say,
            workspaceId,
        ],
    );

    const decline = React.useCallback(async () => {
        const call = incoming;
        if (!call?.chat || !workspaceId) return;
        setIncoming(null);
        dismissed.current.add(call.id);
        await api.chatsIdCallsCallIdDeclinePost(
            workspaceId,
            call.chat,
            call.id,
        );
    }, [api, incoming, workspaceId]);

    const dismiss = React.useCallback(() => {
        setIncoming((known) => {
            if (known) dismissed.current.add(known.id);
            return null;
        });
    }, []);

    // The platform told of the call ringing, once per call, and once when
    // none rings any more.
    const ringingRef = React.useRef(ringing);
    const chatNameRef = React.useRef(chatName);
    // Answering or declining from the platform: the call it was told of,
    // while it still rings here.
    const incomingRef = React.useRef(incoming);
    const answerRef = React.useRef(answer);
    const declineRef = React.useRef(decline);
    React.useEffect(() => {
        ringingRef.current = ringing;
        chatNameRef.current = chatName;
        incomingRef.current = incoming;
        answerRef.current = answer;
        declineRef.current = decline;
    });
    const toldRinging = React.useRef<null | string>(null);
    const ringingId = incoming?.chat ? incoming.id : null;
    const ringingChat = incoming?.chat ?? null;
    const ringingKind = incoming?.kind ?? 'audio';
    // Who calls, once known; told after a few seconds anyway.
    const callerId = (ringingId && incoming?.started_by) || null;
    const callers = useMembers(
        workspacesAPI,
        workspaceId,
        callerId ? [callerId] : [],
    );
    const caller = callerId ? callers[callerId] : null;
    const [waited, setWaited] = React.useState<null | string>(null);
    React.useEffect(() => {
        if (!ringingId) return;
        const timer = setTimeout(() => setWaited(ringingId), NAMES_WAIT);
        return () => clearTimeout(timer);
    }, [ringingId]);
    const namesPending = caller === undefined && waited !== ringingId;
    const ringingChatInfo = ringingChat ? chats.get(ringingChat) : undefined;
    // As the dialog: no Answer when it can't be answered here now. Read
    // when told only: once per call, whatever changes after.
    const answerBlocked = !!useAnswerBlocked();
    const answerBlockedRef = React.useRef(answerBlocked);
    React.useEffect(() => {
        answerBlockedRef.current = answerBlocked;
    });
    React.useEffect(() => {
        if (ringingId === toldRinging.current) return;
        if (ringingId && namesPending) return;
        toldRinging.current = ringingId;
        if (!ringingId || !ringingChat) {
            ringingRef.current?.(null);
            return;
        }
        const who = caller ? memberDisplayName(caller) : __('Someone');
        // A direct chat is named after the caller: said once.
        const where =
            ringingChatInfo && ringingChatInfo.kind !== 'direct'
                ? chatNameRef.current(ringingChatInfo)
                : '';
        const id = ringingId;
        const kind = ringingKind;
        ringingRef.current?.({
            ...(answerBlockedRef.current
                ? {}
                : {
                      answer: async () => {
                          if (incomingRef.current?.id !== id) return;
                          await answerRef.current(kind);
                      },
                  }),
            body:
                kind === 'video'
                    ? __('Incoming video call')
                    : __('Incoming call'),
            chat: ringingChat,
            decline: async () => {
                if (incomingRef.current?.id !== id) return;
                await declineRef.current();
            },
            id,
            kind,
            title: where ? __('%1$s in %2$s', who, where) : who,
        });
    }, [
        __,
        caller,
        memberDisplayName,
        namesPending,
        ringingChat,
        ringingChatInfo,
        ringingId,
        ringingKind,
    ]);
    // Gone while one rings: it rings no more here.
    React.useEffect(
        () => () => {
            if (toldRinging.current) ringingRef.current?.(null);
        },
        [],
    );

    const value = React.useMemo<ICallsValue>(
        () => ({
            active,
            answer,
            answerBot,
            backgroundsSupported,
            cancelSetup,
            clearBotLeft,
            clearNotice,
            confirmSetup,
            decline,
            dismiss,
            end,
            incoming,
            inviteBot,
            join,
            joinEvent,
            leave,
            notice,
            ongoing,
            pin,
            refresh,
            removeBot,
            screenSharing,
            setBackground,
            setCentered,
            setDevice,
            setup,
            setVolume,
            toggleCamera,
            toggleMicrophone,
            toggleScreen,
            volumes,
        }),
        [
            active,
            answer,
            answerBot,
            backgroundsSupported,
            cancelSetup,
            confirmSetup,
            clearBotLeft,
            clearNotice,
            decline,
            dismiss,
            end,
            incoming,
            inviteBot,
            join,
            joinEvent,
            leave,
            notice,
            ongoing,
            pin,
            refresh,
            removeBot,
            screenSharing,
            setBackground,
            setCentered,
            setDevice,
            setup,
            setVolume,
            toggleCamera,
            toggleMicrophone,
            toggleScreen,
            volumes,
        ],
    );

    return (
        <CallsContext.Provider value={value}>{children}</CallsContext.Provider>
    );
}
