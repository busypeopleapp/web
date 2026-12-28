import React from 'react';

import {
    BotConsents,
    type ConsentAnswer,
} from '@busypeople/lib/chats/bot-consents';
import {
    callBots,
    callBotsKey,
    type IBotLeft,
    type ICallBot,
    withBotRights,
} from '@busypeople/lib/chats/call-bots';
import {
    type CallBackground,
    type ICallSetup,
    type ICallVolumes,
    shouldAskCallSetup,
} from '@busypeople/lib/chats/call-setup';
import type { CallEndReason } from '@busypeople/lib/chats/calls';
import { GroupedRead } from '@busypeople/lib/chats/grouped-read';
import {
    deviceProblemOf,
    type IDeviceProblems,
} from '@busypeople/lib/chats/media-problem';
import {
    layerFor,
    screenKey,
    SELF_TILE,
    SFU_STEADY_MS,
    tokenRetryWait,
} from '@busypeople/lib/chats/sfu';
import { describeError } from '@busypeople/lib/error/describe';
import type {
    CallsrestCallAccessOutput as CallAccess,
    CallsrestCallOutput as Call,
    CallsrestConsentOutput as Consent,
} from '@busypeople/server/client/api';
import type {
    CallDeviceKind,
    CallKind,
    CallNotice,
    ICallInSession,
    ICallSessionValue,
    ICallSetupState,
} from '@busypeople/ui/hooks/calls/context';
import useCameraEffects from '@busypeople/ui/hooks/calls/use-camera-effects';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { LocalMedia } from '@busypeople/ui/lib/call-local-media';
import {
    createCallMedia,
    type ICallMediaSession,
    type IRemoteMedia,
    type MediaEnd,
} from '@busypeople/ui/lib/call-media';
import { callEndNotice, callRefusal } from '@busypeople/ui/lib/call-notices';
import {
    loadCallSetup,
    onCallSetupChange,
    saveCallSetup,
} from '@busypeople/ui/lib/call-setup-storage';
import {
    type CallSoundKind,
    playCallSound,
} from '@busypeople/ui/lib/call-sounds';
import { isDesktop } from '@busypeople/ui/lib/desktop';

/** After connecting, those already in the call make no join sound. */
const QUIET_AFTER_CONNECT_MS = 2_000;

/** A fresh SFU token is asked for this long before the current expires. */
const REFRESH_BEFORE_MS = 2 * 60_000;
/** Between two tries of it that failed: 1 s, then longer, up to this. */
const REFRESH_RETRY_MAX_MS = 20_000;
function refreshRetryWait(failures: number): number {
    return Math.min(1_000 * 2 ** failures, REFRESH_RETRY_MAX_MS);
}
/** A level above this makes someone the speaker of the large tile. */
const SPEAKING_LEVEL = 20;

// Tab storage, which a private window or blocked site data may refuse.
function readTab(key: string): null | string {
    try {
        return sessionStorage.getItem(key);
    } catch {
        return null;
    }
}
function writeTab(key: string, value: null | string) {
    try {
        if (value === null) sessionStorage.removeItem(key);
        else sessionStorage.setItem(key, value);
    } catch {
        // Then a reload leaves the call.
    }
}

/**
 * This tab, as a call participant: one per tab, so tabs and devices mix,
 * and the same across a reload, to come back into a call unseen. Kept by
 * storage key.
 */
const tabDevices = new Map<string, string>();
function tabDevice(storageKey: string): string {
    const key = `${storageKey}-device`;
    const known = tabDevices.get(key) ?? readTab(key);
    const id =
        known ??
        (typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `tab-${Date.now()}`);
    if (!known) writeTab(key, id);
    tabDevices.set(key, id);
    return id;
}

/** The call this tab is in, kept for a reload (with its target's fields). */
interface IKeptCall {
    callId: string;
    kind: CallKind;
}

/** The camera and microphone ready for a call, and what they found. */
interface IPrepared {
    backgroundFailed: boolean;
    choices: ICallSetup;
    deviceProblems: IDeviceProblems;
}

/** Whether a source is off; `undefined` without a track. */
function isOff(tracks: MediaStreamTrack[] | undefined): boolean | undefined {
    return tracks?.length ? !tracks[0].enabled : undefined;
}

/** How long "<name> is sharing their screen now" stays. */
const SCREEN_TAKEN_MS = 5_000;

/** Someone's screen, while they share it. */
function liveScreen(r: IRemoteMedia): MediaStream | null {
    return r.screen && !r.muted.screen ? r.screen : null;
}

// The large tile: pinned, else the screen shared, else the last speaker,
// else the first camera.
function featuredOf(
    remote: IRemoteMedia[],
    pinned: null | string,
    lastSpeaker: null | string,
): null | string {
    // The user's own camera, pinned: everyone else small.
    if (pinned === SELF_TILE) return SELF_TILE;
    const keys = new Set(remote.map((r) => r.key));
    const screens = remote.filter(liveScreen).map((r) => screenKey(r.key));
    if (pinned && (keys.has(pinned) || screens.includes(pinned))) {
        return pinned;
    }
    if (screens.length) return screens[0];
    if (lastSpeaker && keys.has(lastSpeaker)) return lastSpeaker;
    return remote.find((r) => r.video)?.key ?? remote[0]?.key ?? null;
}

/**
 * Whether this browser can share a screen: the API, on a computer (phones,
 * tablets and TVs can't, or not usefully).
 */
function canShareScreen(): boolean {
    if (typeof navigator === 'undefined') return false;
    if (typeof navigator.mediaDevices?.getDisplayMedia !== 'function') {
        return false;
    }
    return isDesktop();
}

/** The call a session is in, with where it belongs. */
type Current<T> = ICallInSession & { target: T };

/** How a session reaches what the API says of its call's bots. */
export interface ICallBotsTransport<T> {
    answer: (
        target: T,
        callId: string,
        bot: string,
        answer: ConsentAnswer,
    ) => Promise<Consent>;
    /** What the bots that joined ask the user, and their answers. */
    consents: (target: T, callId: string) => Promise<Consent[]>;
    /** An error saying that there is nothing (left) to answer. */
    isGone: (error: unknown) => boolean;
    /** The call as it is now; `null` once it's over. */
    read: (target: T, callId: string) => Promise<Call | null>;
}

/**
 * How a session reaches its call's API. `T` says where the call belongs
 * (its chat…), as plain values: kept in the tab for a reload.
 */
export interface ICallTransport<T> {
    /** The bots of its calls; absent: none is shown nor answered. */
    bots?: ICallBotsTransport<T>;
    /** Ends the call for everyone; absent when nobody may from here. */
    end?: (target: T, callId: string) => Promise<unknown>;
    /** Joins with this device, again too: a fresh access. */
    join: (target: T, callId: string, device: string) => Promise<CallAccess>;
    leave: (target: T, callId: string, device: string) => Promise<unknown>;
}

export interface ICallSessionOptions<T extends object> {
    /** The user, as the call's participants name them. */
    me?: string;
    /** In a call, joined or come back into. Kept the same across renders. */
    onEnter?: (target: T, call: Call) => void;
    /** The transport can be used: a call kept for a reload is joined. */
    ready: boolean;
    /** Where this tab keeps its call and (`-device`) its call device. */
    storageKey: string;
    /** Kept the same across renders. */
    transport: ICallTransport<T>;
}

/** A session, for what finds and starts its calls. */
export interface ICallSession<T> extends ICallSessionValue {
    active: Current<T> | null;
    /** The call this tab is in now, outside of rendering. */
    current: () => Current<T> | null;
    /** This tab, as a call participant. */
    device: string;
    /** Stops what `prepare` opened: the call won't be entered. */
    discard: () => void;
    /** Into a call, with what `prepare` gave. */
    enter: (
        target: T,
        kind: CallKind,
        access: CallAccess,
        prepared: IPrepared,
    ) => void;
    /** The notifications volume now, outside of rendering. */
    notificationsVolume: () => number;
    /**
     * Opens the camera and microphone, the choices asked first when they
     * aren't remembered (`ask`). `null`: the user gave up.
     */
    prepare: (kind: CallKind, ask: boolean) => Promise<IPrepared | null>;
    say: (notice: CallNotice) => void;
    /**
     * A call changed (`ended`: it's over), as the API's events say:
     * followed when this tab is in it, or just was. `botLeft`: its bot
     * that just left.
     */
    update: (call: Call, ended: boolean, botLeft?: IBotLeft | null) => void;
}

/**
 * The call this tab is in, wherever it belongs: its camera and microphone,
 * everyone else's media through the call's SFU, its devices, background and
 * screen, and coming back into it after a drop or a reload. Finding,
 * starting and ringing calls is its user's.
 */
export default function useCallSession<T extends object>({
    me,
    onEnter,
    ready,
    storageKey,
    transport,
}: ICallSessionOptions<T>): ICallSession<T> {
    const { getLogger } = useLogger();
    const logger = React.useMemo(
        () => getLogger('@busypeople/ui/hooks/calls'),
        [getLogger],
    );
    const device = React.useMemo(() => tabDevice(storageKey), [storageKey]);

    const [active, setActive] = React.useState<Current<T> | null>(null);
    const [notice, setNotice] = React.useState<CallNotice | null>(null);
    // The call that just ended here, for its event to say who ended it.
    const endedCall = React.useRef<null | string>(null);
    const activeRef = React.useRef(active);
    React.useEffect(() => {
        activeRef.current = active;
    }, [active]);
    // The sounds and volumes chosen, kept up as they change (Settings).
    const [prefs, setPrefs] = React.useState(() => {
        const { sounds, volumes } = loadCallSetup();
        return { sounds, volumes };
    });
    const prefsRef = React.useRef(prefs);
    React.useEffect(
        () =>
            onCallSetupChange(({ sounds, volumes }) => {
                prefsRef.current = { sounds, volumes };
                setPrefs({ sounds, volumes });
            }),
        [],
    );
    // A call sound, at the notifications volume, on the chosen speaker.
    const sound = React.useCallback(
        (kind: CallSoundKind) =>
            void playCallSound(
                kind,
                prefsRef.current.sounds[kind],
                prefsRef.current.volumes.notifications,
                activeRef.current?.devices.speaker ?? loadCallSetup().speaker,
            ),
        [],
    );
    // Who is in the call, by person, for their join and leave sounds;
    // quiet until then (connecting, reconnecting: the list fills again).
    const present = React.useRef(new Set<string>());
    const quietUntil = React.useRef(Infinity);
    const media = React.useMemo(() => createCallMedia(), []);
    const session = React.useRef<ICallMediaSession | null>(null);
    const refreshTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
    // Waiting to get back into the call, its token refused.
    const retryTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
    // The latest `connect`: an earlier one does nothing any more.
    const connection = React.useRef<null | object>(null);
    const pinned = React.useRef<null | string>(null);
    const lastSpeaker = React.useRef<null | string>(null);
    // The quality asked for each remote camera, not to ask twice.
    const layers = React.useRef(new Map<string, string>());
    const screenSharing = React.useMemo(canShareScreen, []);
    // Effects on the camera: on computers, like screen sharing.
    // None without a `CameraEffectsProvider` (React Native).
    const processing = useCameraEffects();
    const backgroundsSupported = processing.supported;
    const applyProcessing = processing.apply;
    // This tab's camera and microphone, from the setup to the call's end.
    const localRef = React.useRef<LocalMedia | null>(null);
    // Choosing before a call: its state, and how the choice resolves.
    const [setup, setSetup] = React.useState<ICallSetupState | null>(null);
    const setupRef = React.useRef<ICallSetupState | null>(null);
    const setupDone = React.useRef<((go: boolean) => void) | null>(null);

    const takenTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);

    // The bots of the call: read again when told, and the user's answers.
    const botsRead = React.useRef<GroupedRead | null>(null);
    const consents = React.useRef<BotConsents | null>(null);
    // By call: those still recording a refusal, taken back when coming back.
    const consentsOf = React.useRef(new Map<string, BotConsents>());
    // Every bot seen in the call, to name one once it left; those said.
    const botsSeen = React.useRef(new Map<string, ICallBot>());
    const botsLeft = React.useRef(new Set<string>());

    // A call read or told of: its bots remembered.
    const seeBots = React.useCallback((call: Call) => {
        for (const bot of callBots(call)) botsSeen.current.set(bot.id, bot);
    }, []);

    // Says once that a bot left: the media server and the API both tell.
    const sayBotLeft = React.useCallback(({ id, reason }: IBotLeft) => {
        const bot = botsSeen.current.get(id);
        if (!bot || botsLeft.current.has(id)) return;
        botsLeft.current.add(id);
        setActive((a) =>
            a
                ? {
                      ...a,
                      botLeft: { bot, reason },
                      // Gone from the list at once, before it's read.
                      call: {
                          ...a.call,
                          bots: a.call.bots?.filter((b) => b.id !== id),
                      },
                      consents: a.consents.filter((c) => c.bot !== id),
                  }
                : a,
        );
    }, []);

    const stopBots = React.useCallback(() => {
        botsRead.current?.stop();
        botsRead.current = null;
        consents.current?.leave();
        consents.current = null;
        botsSeen.current.clear();
        botsLeft.current.clear();
    }, []);

    const followBots = React.useCallback(
        (target: T, call: Call) => {
            stopBots();
            const { bots } = transport;
            // An older server says nothing of bots: nothing is asked.
            if (!bots || !(call as Partial<Call>).bots) return;
            const callId = call.id;
            seeBots(call);
            const still = () => activeRef.current?.call.id === callId;
            const read = new GroupedRead(async () => {
                try {
                    const fresh = await bots.read(target, callId);
                    // Over: the media server says it.
                    if (!fresh || !still()) return;
                    seeBots(fresh);
                    setActive((a) =>
                        a?.call.id === callId
                            ? {
                                  ...a,
                                  botLeft: callBots(fresh).length
                                      ? null
                                      : a.botLeft,
                                  call: fresh,
                              }
                            : a,
                    );
                    const joined = callBots(fresh).some(
                        (b) => b.state !== 'invited',
                    );
                    const list = joined
                        ? await bots.consents(target, callId)
                        : [];
                    if (still()) mine.read(list);
                } catch (err) {
                    logger.debug(
                        'could not read the bots of the call',
                        describeError(err),
                    );
                    throw err;
                }
            });
            const mine =
                consentsOf.current.get(callId) ??
                new BotConsents({
                    answer: (bot, answer) =>
                        bots.answer(target, callId, bot, answer),
                    cut: (bot, number) =>
                        session.current?.refuseAudio(bot, number) ?? null,
                    isGone: bots.isGone,
                    onChange: (list) =>
                        setActive((a) =>
                            a?.call.id === callId
                                ? { ...a, consents: list }
                                : a,
                        ),
                    readAgain: () => botsRead.current?.ask(),
                });
            consentsOf.current.set(callId, mine);
            consents.current = mine;
            botsRead.current = read;
            mine.comeBack();
            read.ask();
        },
        [logger, seeBots, stopBots, transport],
    );

    // Out of the call here: media stopped.
    const exit = React.useCallback(() => {
        // The call is over here: its sound.
        if (activeRef.current) sound('end');
        clearTimeout(refreshTimer.current);
        clearTimeout(retryTimer.current);
        connection.current = null;
        stopBots();
        session.current?.leave();
        session.current = null;
        localRef.current?.stop();
        localRef.current = null;
        activeRef.current?.screen?.getTracks().forEach((t) => t.stop());
        clearTimeout(takenTimer.current);
        layers.current.clear();
        pinned.current = null;
        lastSpeaker.current = null;
        activeRef.current = null;
        setActive(null);
        writeTab(storageKey, null);
    }, [sound, stopBots, storageKey]);

    // Asks each remote camera's quality: high for the large tile, low for
    // the thumbnails.
    const askLayers = React.useCallback((current: ICallInSession) => {
        for (const r of current.remote) {
            if (!r.video) continue;
            const quality = layerFor(r.key === current.featured, true);
            if (layers.current.get(r.key) === quality) continue;
            layers.current.set(r.key, quality);
            session.current?.setLayer(r.user, r.device, quality);
        }
    }, []);

    const setRemote = React.useCallback(
        (callId: string, remote: IRemoteMedia[]) => {
            const speaker = [...remote]
                .filter((r) => r.level >= SPEAKING_LEVEL)
                .sort((a, b) => b.level - a.level)[0];
            if (speaker) lastSpeaker.current = speaker.key;
            const people = new Set(remote.map((r) => r.user));
            if (Date.now() >= quietUntil.current) {
                if ([...people].some((u) => !present.current.has(u))) {
                    sound('join');
                } else if ([...present.current].some((u) => !people.has(u))) {
                    sound('leave');
                }
            }
            present.current = people;
            setActive((current) => {
                if (current?.call.id !== callId) return current;
                const next = {
                    ...current,
                    featured: featuredOf(
                        remote,
                        pinned.current,
                        lastSpeaker.current,
                    ),
                    remote,
                };
                askLayers(next);
                return next;
            });
        },
        [askLayers, sound],
    );

    // The media session of a call, through its SFU (none: no media). It
    // refreshes its token before expiry, and gets back in when the SFU
    // drops it for good.
    const connect = React.useCallback(
        (target: T, kind: CallKind, first: CallAccess) => {
            const callId = first.call.id;
            const own = {};
            connection.current = own;
            const mine = () =>
                connection.current === own &&
                activeRef.current?.call.id === callId;

            // Tokens refused in a row; none once a session was steady.
            let refused = 0;
            let connectedAt: null | number = null;
            const disconnected = () => {
                if (
                    connectedAt !== null &&
                    Date.now() - connectedAt >= SFU_STEADY_MS
                ) {
                    refused = 0;
                }
                connectedAt = null;
            };

            // Back into the call, by the API: a new token, and session.
            const rejoin = async () => {
                try {
                    const access = await transport.join(target, callId, device);
                    // Left meanwhile, or in it again.
                    if (mine()) run(access);
                } catch (err) {
                    logger.warn(
                        'could not get back into the call',
                        describeError(err),
                    );
                    // Left meanwhile: nothing to say.
                    if (!mine()) return;
                    exit();
                    setNotice(callRefusal(err));
                }
            };

            // A fresh token, this long before it expires; asked again until
            // then when it can't be had. Past it, the media server closes
            // the session, and `rejoin` says why it can't be back.
            const scheduleRefresh = (access: CallAccess) => {
                clearTimeout(refreshTimer.current);
                const expires = access.sfu
                    ? Date.parse(access.sfu.expires_at)
                    : NaN;
                if (!Number.isFinite(expires)) return;
                const refresh = async (failures: number) => {
                    try {
                        const fresh = await transport.join(
                            target,
                            callId,
                            device,
                        );
                        if (!mine()) return;
                        if (fresh.sfu) {
                            session.current?.refresh(fresh.sfu.token);
                        }
                        scheduleRefresh(fresh);
                    } catch (err) {
                        logger.debug(
                            'could not refresh the call token',
                            describeError(err),
                        );
                        const wait = refreshRetryWait(failures);
                        if (!mine() || Date.now() + wait >= expires) return;
                        clearTimeout(refreshTimer.current);
                        refreshTimer.current = setTimeout(
                            () => void refresh(failures + 1),
                            wait,
                        );
                    }
                };
                refreshTimer.current = setTimeout(
                    () => void refresh(0),
                    Math.max(0, expires - Date.now() - REFRESH_BEFORE_MS),
                );
            };

            // Stopped for good: why decides what follows.
            const onEnd = (reason: MediaEnd, endReason?: CallEndReason) => {
                if (!mine()) return;
                session.current = null;
                disconnected();
                consents.current?.disconnected();
                switch (reason) {
                    case 'ended':
                        // Why, from the SFU; who, when the event comes
                        // (known already when it's who started it).
                        endedCall.current = callId;
                        exit();
                        setNotice(
                            callEndNotice(
                                endReason,
                                endReason === 'initiator'
                                    ? first.call.started_by
                                    : undefined,
                                me,
                                !!first.call.event,
                            ),
                        );
                        return;
                    case 'revoked':
                        // Their access was withdrawn: not back into it.
                        exit();
                        setNotice({ kind: 'revoked' });
                        return;
                    case 'replaced':
                        // Another tab of this device has the call.
                        exit();
                        setNotice({ kind: 'replaced' });
                        return;
                    case 'full':
                        exit();
                        setNotice({ kind: 'full' });
                        void transport
                            .leave(target, callId, device)
                            .catch(() => undefined);
                        return;
                    case 'token':
                    case 'expired': {
                        const wait =
                            reason === 'token' ? tokenRetryWait(++refused) : 0;
                        if (wait === null) {
                            // Refused each time: not asked for ever.
                            logger.warn('call tokens refused, giving up');
                            exit();
                            setNotice({ kind: 'lost' });
                            void transport
                                .leave(target, callId, device)
                                .catch(() => undefined);
                            return;
                        }
                        clearTimeout(refreshTimer.current);
                        quietUntil.current = Infinity;
                        setActive((a) =>
                            a?.call.id === callId
                                ? { ...a, reconnecting: true }
                                : a,
                        );
                        clearTimeout(retryTimer.current);
                        retryTimer.current = setTimeout(
                            () => void rejoin(),
                            wait,
                        );
                        return;
                    }
                    case 'failed':
                        setActive((a) =>
                            a?.call.id === callId
                                ? { ...a, problem: 'failed', remote: [] }
                                : a,
                        );
                }
            };

            const run = (access: CallAccess) => {
                session.current?.leave();
                // As this tab is now: coming back, its screen is still
                // captured, and its microphone or camera may be off.
                const now = activeRef.current;
                const screen =
                    now?.screen
                        ?.getVideoTracks()
                        .find((t) => t.readyState === 'live') ?? null;
                session.current = media.connect({
                    access,
                    kind,
                    local: () => activeRef.current?.local ?? null,
                    muted: {
                        audio: isOff(now?.local?.getAudioTracks()),
                        screen: !screen,
                        video: isOff(now?.local?.getVideoTracks()),
                    },
                    onBotsChanged: (left) => {
                        if (!mine()) return;
                        if (left) sayBotLeft(left);
                        botsRead.current?.ask();
                    },
                    onEnd,
                    onRemote: (remote) => setRemote(callId, remote),
                    onScreenTaken: ({ user: by }) => {
                        if (!mine()) return;
                        activeRef.current?.screen
                            ?.getTracks()
                            .forEach((t) => t.stop());
                        clearTimeout(takenTimer.current);
                        takenTimer.current = setTimeout(
                            () =>
                                setActive((a) =>
                                    a?.call.id === callId
                                        ? { ...a, screenTakenBy: null }
                                        : a,
                                ),
                            SCREEN_TAKEN_MS,
                        );
                        setActive((a) =>
                            a?.call.id === callId
                                ? { ...a, screen: null, screenTakenBy: by }
                                : a,
                        );
                    },
                    onStatus: (status) => {
                        if (status === 'connected') {
                            connectedAt = Date.now();
                            // A new room to the SFU: asked again.
                            layers.current.clear();
                            consents.current?.connected(
                                !!session.current?.takesRefusals,
                            );
                            // What changed while away wasn't told.
                            botsRead.current?.ask();
                        } else {
                            disconnected();
                            consents.current?.disconnected();
                        }
                        // Those already there, or coming back: no sound.
                        quietUntil.current =
                            status === 'connected'
                                ? Date.now() + QUIET_AFTER_CONNECT_MS
                                : Infinity;
                        setActive((current) =>
                            current?.call.id === callId
                                ? {
                                      ...current,
                                      reconnecting: status === 'reconnecting',
                                  }
                                : current,
                        );
                    },
                    screen,
                });
                if (!session.current) {
                    setActive((current) =>
                        current?.call.id === callId
                            ? {
                                  ...current,
                                  problem: 'unavailable',
                                  reconnecting: false,
                              }
                            : current,
                    );
                    return;
                }
                scheduleRefresh(access);
            };

            run(first);
        },
        [device, exit, logger, me, media, sayBotLeft, setRemote, transport],
    );

    const update = React.useCallback(
        (call: Call, ended: boolean, botLeft?: IBotLeft | null) => {
            // Just ended through the SFU: the event says who ended it.
            if (endedCall.current === call.id && ended) {
                endedCall.current = null;
                const said = callEndNotice(
                    call.end_reason,
                    call.ended_by,
                    me,
                    !!call.event,
                );
                setNotice((shown) =>
                    said || shown?.kind === 'ended' ? said : shown,
                );
                return;
            }
            // Ours, updated or over.
            if (activeRef.current?.call.id !== call.id) return;
            if (ended) {
                exit();
                endedCall.current = call.id;
                setNotice(
                    callEndNotice(
                        call.end_reason,
                        call.ended_by,
                        me,
                        !!call.event,
                    ),
                );
                return;
            }
            // Its bot isn't as known: who it hears is read again too.
            if (callBotsKey(call) !== callBotsKey(activeRef.current.call)) {
                botsRead.current?.ask();
            }
            seeBots(call);
            if (botLeft) sayBotLeft(botLeft);
            setActive((current) =>
                current?.call.id === call.id
                    ? { ...current, call: withBotRights(current.call, call) }
                    : current,
            );
        },
        [exit, me, sayBotLeft, seeBots],
    );

    // The camera and microphone for a call, with the user's choices; asked
    // first when they aren't remembered (`ask`). `null`: the user gave up.
    const prepare = React.useCallback(
        async (kind: CallKind, ask: boolean): Promise<IPrepared | null> => {
            localRef.current?.stop();
            const choices = loadCallSetup();
            const { media, problems } = await LocalMedia.open(
                kind === 'video',
                {
                    camera: choices.camera,
                    microphone: choices.microphone,
                },
            );
            localRef.current = media;
            const backgroundFailed =
                kind === 'video'
                    ? !(await applyProcessing(
                          media,
                          choices.background,
                          choices.centered,
                      ))
                    : false;
            if (!ask || !shouldAskCallSetup(choices)) {
                return { backgroundFailed, choices, deviceProblems: problems };
            }
            const state: ICallSetupState = {
                backgroundFailed,
                choices,
                deviceProblems: problems,
                kind,
                local: media?.stream ?? null,
            };
            setupRef.current = state;
            setSetup(state);
            const go = await new Promise<boolean>((resolve) => {
                setupDone.current = resolve;
            });
            const chosen = setupRef.current;
            setupRef.current = null;
            setupDone.current = null;
            setSetup(null);
            if (!go || !chosen) {
                localRef.current?.stop();
                localRef.current = null;
                return null;
            }
            return {
                backgroundFailed: chosen.backgroundFailed,
                choices: chosen.choices,
                deviceProblems: chosen.deviceProblems,
            };
        },
        [applyProcessing],
    );

    const confirmSetup = React.useCallback((remember: boolean) => {
        const current = setupRef.current;
        if (!current) return;
        const choices = { ...current.choices, remember };
        setupRef.current = { ...current, choices };
        saveCallSetup(choices);
        setupDone.current?.(true);
    }, []);
    const cancelSetup = React.useCallback(() => setupDone.current?.(false), []);

    // Into a call with this tab: the prepared camera and microphone, then
    // the media.
    const enter = React.useCallback(
        (
            target: T,
            kind: CallKind,
            access: CallAccess,
            prepared: IPrepared,
        ) => {
            const media = localRef.current;
            const stream = media?.stream ?? null;
            const call = access.call;
            // Another device or effect: sent in place of the current one.
            if (media) {
                media.onTrack = (source, track) =>
                    void session.current
                        ?.setTrack(source, track)
                        .catch(() => undefined);
            }
            const { choices } = prepared;
            const next: Current<T> = {
                background: prepared.backgroundFailed
                    ? { kind: 'none' }
                    : choices.background,
                backgroundFailed: prepared.backgroundFailed,
                botLeft: null,
                call,
                camera: kind === 'video' && !!stream?.getVideoTracks().length,
                centered: !prepared.backgroundFailed && choices.centered,
                consents: [],
                deviceProblems: prepared.deviceProblems,
                devices: {
                    camera: choices.camera,
                    microphone: choices.microphone,
                    speaker: choices.speaker,
                },
                featured: null,
                kind,
                local: stream,
                microphone: !!stream?.getAudioTracks().length,
                problem: null,
                reconnecting: false,
                remote: [],
                screen: null,
                screenTakenBy: null,
                target,
            };
            activeRef.current = next;
            setActive(next);
            writeTab(
                storageKey,
                JSON.stringify({ ...target, callId: call.id, kind }),
            );
            onEnter?.(target, call);
            followBots(target, call);
            // In: its sound.
            sound('start');
            // Without a camera or microphone, it still hears and sees.
            connect(target, kind, access);
        },
        [connect, followBots, onEnter, sound, storageKey],
    );

    const discard = React.useCallback(() => {
        localRef.current?.stop();
        localRef.current = null;
    }, []);

    const leave = React.useCallback(async () => {
        const current = activeRef.current;
        exit();
        if (!current) return;
        await transport.leave(current.target, current.call.id, device);
    }, [device, exit, transport]);

    const end = React.useCallback(async () => {
        const current = activeRef.current;
        if (!current || !transport.end) return;
        exit();
        await transport.end(current.target, current.call.id);
    }, [exit, transport]);

    // Starts the camera or microphone that couldn't start (another app
    // held it, the system refused it…), in the setup or the call: sent
    // once it does, its problem cleared; else its problem now. Rejects
    // when it can't start.
    const startDevice = React.useCallback(
        async (kind: 'camera' | 'microphone', id?: string) => {
            const callId = activeRef.current?.call.id;
            const inSetup = !!setupRef.current;
            const known = localRef.current;
            // Sent in place of the nothing sent so far.
            const media =
                known ??
                LocalMedia.empty(
                    callId
                        ? (source, track) =>
                              void session.current
                                  ?.setTrack(source, track)
                                  .catch(() => undefined)
                        : undefined,
                );
            // Starting from none: on once it does, and its problem said
            // if it can't (a device switch that fails keeps the current
            // one, with nothing to say).
            const had = !!(
                kind === 'camera'
                    ? known?.stream.getVideoTracks()
                    : known?.stream.getAudioTracks()
            )?.length;
            const solved = (problem: IDeviceProblems[typeof kind]) => {
                const pending = setupRef.current;
                if (inSetup && pending) {
                    const next = {
                        ...pending,
                        deviceProblems: {
                            ...pending.deviceProblems,
                            [kind]: problem,
                        },
                        local: localRef.current?.stream ?? pending.local,
                    };
                    setupRef.current = next;
                    setSetup(next);
                    return;
                }
                setActive((a) =>
                    a && a.call.id === callId
                        ? {
                              ...a,
                              deviceProblems: {
                                  ...a.deviceProblems,
                                  [kind]: problem,
                              },
                              local: localRef.current?.stream ?? a.local,
                              ...(problem || had
                                  ? {}
                                  : kind === 'camera'
                                    ? { camera: true }
                                    : { microphone: true }),
                          }
                        : a,
                );
            };
            try {
                if (kind === 'camera') await media.setCamera(id);
                else await media.setMicrophone(id);
            } catch (err) {
                if (!known) media.stop();
                if (!had) solved(deviceProblemOf(err));
                throw err;
            }
            // Left (or given up) meanwhile: not kept.
            const still = inSetup
                ? !!setupRef.current
                : !!callId && activeRef.current?.call.id === callId;
            if (!still || (known && localRef.current !== known)) {
                if (!known) media.stop();
                return;
            }
            if (!known) localRef.current = media;
            if (callId && !inSetup && !had) {
                session.current?.setMuted(
                    kind === 'camera' ? 'video' : 'audio',
                    false,
                );
            }
            solved(null);
        },
        [],
    );

    // A source off or on: the track stops sending, and the others are told.
    // One that couldn't start is tried again.
    const starting = React.useRef(new Set<'camera' | 'microphone'>());
    const toggle = React.useCallback(
        (source: 'audio' | 'video') => {
            const current = activeRef.current;
            if (!current) return;
            const kind = source === 'audio' ? 'microphone' : 'camera';
            const tracks =
                source === 'audio'
                    ? (current.local?.getAudioTracks() ?? [])
                    : (current.local?.getVideoTracks() ?? []);
            if (!tracks.length) {
                if (source === 'video' && current.kind !== 'video') return;
                // Already trying: once.
                if (starting.current.has(kind)) return;
                starting.current.add(kind);
                void startDevice(kind, current.devices[kind])
                    .catch((err: unknown) =>
                        logger.debug(
                            'could not start the device again',
                            describeError(err),
                        ),
                    )
                    .finally(() => starting.current.delete(kind));
                return;
            }
            const on = !tracks[0].enabled;
            if (localRef.current) localRef.current.setEnabled(source, on);
            else for (const track of tracks) track.enabled = on;
            session.current?.setMuted(source, !on);
            setActive((a) =>
                a?.call.id !== current.call.id
                    ? a
                    : source === 'audio'
                      ? { ...a, microphone: on }
                      : { ...a, camera: on },
            );
        },
        [logger, startDevice],
    );
    const toggleMicrophone = React.useCallback(() => toggle('audio'), [toggle]);
    const toggleCamera = React.useCallback(() => toggle('video'), [toggle]);

    // Kept for the next calls, the remembered or not as it was.
    const keep = React.useCallback((change: Partial<ICallSetup>) => {
        saveCallSetup({ ...loadCallSetup(), ...change });
    }, []);

    const setDevice = React.useCallback(
        async (kind: CallDeviceKind, id?: string) => {
            // No camera in an audio call: only remembered.
            const audioOnly =
                (setupRef.current ?? activeRef.current)?.kind === 'audio';
            if (kind === 'microphone' || (kind === 'camera' && !audioOnly)) {
                await startDevice(kind, id);
            }
            const pending = setupRef.current;
            if (pending) {
                const next = {
                    ...pending,
                    choices: { ...pending.choices, [kind]: id },
                };
                setupRef.current = next;
                setSetup(next);
                return;
            }
            keep({ [kind]: id });
            setActive((a) =>
                a ? { ...a, devices: { ...a.devices, [kind]: id } } : a,
            );
        },
        [keep, startDevice],
    );

    // A background and centering on the camera, in the setup or the call.
    const process = React.useCallback(
        async (background: CallBackground, centered: boolean) => {
            const ok = await applyProcessing(
                localRef.current,
                background,
                centered,
            );
            const shown: CallBackground = ok ? background : { kind: 'none' };
            const on = ok && centered;
            const pending = setupRef.current;
            if (pending) {
                const next = {
                    ...pending,
                    backgroundFailed: !ok,
                    choices: {
                        ...pending.choices,
                        background: shown,
                        centered: on,
                    },
                };
                setupRef.current = next;
                setSetup(next);
                return;
            }
            keep({ background: shown, centered: on });
            setActive((a) =>
                a
                    ? {
                          ...a,
                          background: shown,
                          backgroundFailed: !ok,
                          centered: on,
                      }
                    : a,
            );
        },
        [applyProcessing, keep],
    );
    // What is shown now: in the setup, else in the call.
    const shownNow = React.useCallback(
        () =>
            setupRef.current?.choices ?? {
                background: activeRef.current?.background ?? {
                    kind: 'none' as const,
                },
                centered: activeRef.current?.centered ?? false,
            },
        [],
    );
    const setBackground = React.useCallback(
        (background: CallBackground) =>
            process(background, shownNow().centered),
        [process, shownNow],
    );
    const setCentered = React.useCallback(
        (centered: boolean) => process(shownNow().background, centered),
        [process, shownNow],
    );

    // Sharing a screen, or stopping: the browser asks which; its own
    // "Stop sharing" stops it too.
    const toggleScreen = React.useCallback(async () => {
        const current = activeRef.current;
        if (!current || current.kind !== 'video') return;
        const callId = current.call.id;
        const stop = () => {
            activeRef.current?.screen?.getTracks().forEach((t) => t.stop());
            void session.current?.shareScreen(null);
            setActive((a) =>
                a?.call.id === callId ? { ...a, screen: null } : a,
            );
        };
        if (current.screen) {
            stop();
            return;
        }
        let stream: MediaStream;
        try {
            stream = await navigator.mediaDevices.getDisplayMedia({
                audio: false,
                video: true,
            });
        } catch {
            // Cancelled in the browser's dialog, or refused.
            return;
        }
        const track = stream.getVideoTracks()[0];
        if (!track || activeRef.current?.call.id !== callId) {
            stream.getTracks().forEach((t) => t.stop());
            return;
        }
        // Text and lines stay sharp, rather than motion smooth.
        track.contentHint = 'detail';
        track.addEventListener('ended', () => {
            if (activeRef.current?.screen === stream) stop();
        });
        clearTimeout(takenTimer.current);
        setActive((a) =>
            a?.call.id === callId
                ? { ...a, screen: stream, screenTakenBy: null }
                : a,
        );
        activeRef.current = {
            ...activeRef.current,
            screen: stream,
            screenTakenBy: null,
        };
        await session.current?.shareScreen(track);
    }, []);

    const setVolume = React.useCallback(
        (kind: keyof ICallVolumes, volume: number) => {
            const setup = loadCallSetup();
            saveCallSetup({
                ...setup,
                volumes: { ...setup.volumes, [kind]: volume },
            });
        },
        [],
    );

    const pin = React.useCallback(
        (key: null | string) => {
            pinned.current = key;
            const current = activeRef.current;
            if (current) setRemote(current.call.id, current.remote);
        },
        [setRemote],
    );

    const clearNotice = React.useCallback(() => setNotice(null), []);

    const answerBot = React.useCallback(
        (bot: string, answer: ConsentAnswer) => {
            if (answer === 'accepted') consents.current?.accept(bot);
            else consents.current?.refuse(bot);
        },
        [],
    );
    const clearBotLeft = React.useCallback(
        () => setActive((a) => a && { ...a, botLeft: null }),
        [],
    );

    // Reloaded in a call: back into it, with the same device. Within the
    // SFU's grace time, the others never see it leave; later, it joins
    // again. Closing the tab leaves nothing behind: the SFU and the API
    // drop a device that doesn't come back.
    const resumed = React.useRef(false);
    React.useEffect(() => {
        if (resumed.current || !ready) return;
        resumed.current = true;
        const raw = readTab(storageKey);
        if (!raw) return;
        let kept: IKeptCall & T;
        try {
            kept = JSON.parse(raw) as IKeptCall & T;
        } catch {
            writeTab(storageKey, null);
            return;
        }
        const { callId, kind, ...rest } = kept;
        const target = rest as unknown as T;
        void (async () => {
            try {
                // In first: refused, the camera never opens.
                const access = await transport.join(target, callId, device);
                // Back with the kept choices, without asking.
                const prepared = await prepare(kind, false);
                if (prepared) enter(target, kind, access, prepared);
            } catch (err) {
                // Over, or not allowed any more: said.
                logger.debug(
                    'could not come back into the call',
                    describeError(err),
                );
                writeTab(storageKey, null);
                setNotice(callRefusal(err));
            }
        })();
    }, [device, enter, logger, prepare, ready, storageKey, transport]);

    // Gone with its page: nothing stays open. Still kept for a reload.
    React.useEffect(
        () => () => {
            clearTimeout(refreshTimer.current);
            clearTimeout(retryTimer.current);
            clearTimeout(takenTimer.current);
            connection.current = null;
            stopBots();
            session.current?.leave();
            session.current = null;
            localRef.current?.stop();
            localRef.current = null;
            activeRef.current?.screen?.getTracks().forEach((t) => t.stop());
            activeRef.current = null;
        },
        [stopBots],
    );

    const current = React.useCallback(() => activeRef.current, []);
    const notificationsVolume = React.useCallback(
        () => prefsRef.current.volumes.notifications,
        [],
    );

    return {
        active,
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
        say: setNotice,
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
        volumes: prefs.volumes,
    };
}
