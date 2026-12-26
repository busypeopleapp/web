import React from 'react';

import type { IEventCallTarget } from '@busypeople/lib/calendars/event-call';
import type {
    ConsentAnswer,
    IBotConsent,
} from '@busypeople/lib/chats/bot-consents';
import type { BotLeftReason, ICallBot } from '@busypeople/lib/chats/call-bots';
import type {
    CallBackground,
    ICallSetup,
    ICallVolumes,
} from '@busypeople/lib/chats/call-setup';
import type { IDeviceProblems } from '@busypeople/lib/chats/media-problem';
import type { CallsrestCallOutput as Call } from '@busypeople/server/client/api';
import defaultValue from '@busypeople/ui/hooks/calls/default';
import type { IRemoteMedia } from '@busypeople/ui/lib/call-media';

export type CallKind = 'audio' | 'video';

/**
 * Why this tab's media isn't flowing (the camera's and microphone's own
 * problems are `deviceProblems`):
 * - `unavailable`: this call has no media server;
 * - `failed`: the media server couldn't be reached.
 */
export type MediaProblem = 'failed' | 'unavailable';

/**
 * Why the user is out of a call without leaving it, said once then
 * cleared:
 * - `full`: the call has as many people as it can take;
 * - `replaced`: another tab of this device took it over;
 * - `quota`: the workspace used up its monthly call hours (refused, or
 *   cut while going on);
 * - `ended`: someone else ended it for everyone (`by`, their id, when
 *   known; `event`: from its event), or it went on too long;
 * - `lost`: its media server kept refusing to let them back in;
 * - `refused`: it couldn't be joined, or got back into (`message`, from
 *   the server);
 * - `revoked`: a guest whose access was withdrawn.
 */
export type CallNotice =
    | {
          by?: string;
          kind: 'ended';
          reason: 'admin' | 'event' | 'expired' | 'initiator';
      }
    | { kind: 'full' }
    | { kind: 'lost' }
    | { kind: 'no_server' }
    | { kind: 'quota' }
    | { kind: 'refused'; message: string }
    | { kind: 'replaced' }
    | { kind: 'revoked' };

/** A device kind the user picks. */
export type CallDeviceKind = 'camera' | 'microphone' | 'speaker';

/**
 * Choosing the devices and background before a call starts (when not
 * remembered): the camera and microphone open for a preview, used by the
 * call once confirmed.
 */
export interface ICallSetupState {
    /** The background shown, and whether it failed to run here. */
    backgroundFailed: boolean;
    choices: ICallSetup;
    /**
     * Why the camera or the microphone couldn't start, each (cleared once
     * it does).
     */
    deviceProblems: IDeviceProblems;
    kind: CallKind;
    /** The preview: the camera (with its background) and microphone. */
    local: MediaStream | null;
}

/** A bot that left the call the user is in. */
export interface ICallBotLeft {
    bot: ICallBot;
    reason: BotLeftReason;
}

/** The call this tab is in, wherever it belongs. */
export interface ICallInSession {
    /** The background behind the user's camera. */
    background: CallBackground;
    /** The background couldn't run in this browser (none is shown). */
    backgroundFailed: boolean;
    /** The bot that just left the call, until cleared or another comes. */
    botLeft: ICallBotLeft | null;
    call: Call;
    camera: boolean;
    /** The camera follows the face, head and neck centered. */
    centered: boolean;
    /**
     * What each bot that joined asks the user, and their answer (none for
     * one only invited).
     */
    consents: IBotConsent[];
    /**
     * Why the camera or the microphone couldn't start, each (it still
     * hears and sees); turning it on tries again.
     */
    deviceProblems: IDeviceProblems;
    /** The devices picked (none: the system's default). */
    devices: Partial<Record<CallDeviceKind, string>>;
    /**
     * The large tile: the pinned device, else the one speaking last, else
     * the first camera (`user/device`).
     */
    featured: null | string;
    kind: CallKind;
    /** This tab's camera and microphone, once allowed. */
    local: MediaStream | null;
    microphone: boolean;
    problem: MediaProblem | null;
    /** The media connection: reconnecting after a drop. */
    reconnecting: boolean;
    /** Everyone else's media. */
    remote: IRemoteMedia[];
    /** The screen this tab shares, while it does. */
    screen: MediaStream | null;
    /**
     * Who took the screen from this tab (`user`), said for a few seconds:
     * one screen per call.
     */
    screenTakenBy: null | string;
}

/** A calendar event's call, with what the call shows of its event. */
export interface IEventCall extends IEventCallTarget {
    /** The user created the event: they may end its call. */
    organizer: boolean;
    title: string;
}

/**
 * A call to run somewhere else than this page (the desktop's call window):
 * a chat's (joined, or started), an event's (the same), or the one ringing
 * (`answer`, its id) to answer.
 */
export type ICallElsewhere =
    | { answer: string; chat: string; kind: CallKind }
    | { chat: string; kind: CallKind }
    | { event: IEventCall; kind: CallKind };

/**
 * A call ringing for the user, as the platform is told of it (see
 * `CallsProvider`'s `ringing`), to show it outside the page (the desktop's
 * notification of the system) and act on it from there. Only a chat's
 * calls ring.
 */
export interface ICallRinging {
    /**
     * Answers it with its own kind, as the incoming-call dialog's main
     * button does (with `openCall`: in the call window). Nothing once it
     * no longer rings here. Absent: it can't be answered here now (the
     * dialog shows no Answer either: a read-only workspace, outside
     * working hours); not told again if that changes while it rings.
     */
    answer?: () => Promise<void>;
    /** What it is, translated: "Incoming video call", "Incoming call". */
    body: string;
    chat: string;
    /**
     * Declines it, as the dialog's Decline does. Nothing once it no longer
     * rings here.
     */
    decline: () => Promise<void>;
    id: string;
    /** The call's own kind. */
    kind: CallKind;
    /**
     * Who calls, as the dialog names them: the caller's name ("Someone"
     * when unknown), and in a chat other than a direct one, its name too.
     */
    title: string;
}

/** Where a call belongs: its chat, or its calendar event. */
export type ICallPlace =
    | { chatId: string; event?: undefined }
    | { chatId?: undefined; event: IEventCallTarget };

/** A bot to invite to a call. */
export interface IBotInvitation {
    /** Its member. */
    bot: string;
    /** A project the call is about, told to the bot when it sees it. */
    project?: null | string;
}

/** The call this tab is in: the chat `chatId`'s, or a calendar event's. */
export interface IActiveCall extends ICallInSession {
    chatId?: string;
    event?: IEventCall;
}

/** The call this tab is in and what can be done in it, for any call. */
export interface ICallSessionValue {
    /** The call this tab is in, if any. */
    active: ICallInSession | null;
    /**
     * Lets a bot of the call have the user's audio, or not, on all their
     * devices (see the call's `consents`).
     */
    answerBot: (bot: string, answer: ConsentAnswer) => void;
    /**
     * Backgrounds (blur, images) can run here: a computer's browser that
     * can stream a canvas.
     */
    backgroundsSupported: boolean;
    /** Leaves the setup without starting or answering the call. */
    cancelSetup: () => void;
    /** The bot that left was seen (see the call's `botLeft`). */
    clearBotLeft: () => void;
    clearNotice: () => void;
    /** Starts or answers the call with the setup's choices. */
    confirmSetup: (remember: boolean) => void;
    /** Ends the call for everyone (who started it, admins). */
    end: () => Promise<void>;
    /** Leaves the call. */
    leave: () => Promise<void>;
    /** Why the last call ended here on its own, until cleared. */
    notice: CallNotice | null;
    /** Pins someone's tile large (`null` unpins). */
    pin: (key: null | string) => void;
    /**
     * This device can share its screen: a computer's browser (not a
     * phone, tablet or TV).
     */
    screenSharing: boolean;
    /** Shows another background, in the setup or the call. */
    setBackground: (background: CallBackground) => Promise<void>;
    /** Keeps the face centered or not, in the setup or the call. */
    setCentered: (centered: boolean) => Promise<void>;
    /**
     * Uses another device (none: the default), in the setup or the call.
     * Rejects when it can't be opened.
     */
    setDevice: (kind: CallDeviceKind, id?: string) => Promise<void>;
    /** Choosing devices and background before a call, if now. */
    setup: ICallSetupState | null;
    /** Sets a volume (0 to 1), kept on this device. */
    setVolume: (kind: keyof ICallVolumes, volume: number) => void;
    /**
     * Turns the camera off or on; on while it couldn't start, tries to
     * start it again.
     */
    toggleCamera: () => void;
    /** Like `toggleCamera`, for the microphone. */
    toggleMicrophone: () => void;
    /** Shares a screen (picked in the browser's dialog), or stops. */
    toggleScreen: () => Promise<void>;
    /** Calls' and notifications' volumes, as chosen. */
    volumes: ICallVolumes;
}

/** Calls of the workspace's chats and calendar events. */
export interface ICallsValue extends ICallSessionValue {
    /** The call this tab is in, if any. */
    active: IActiveCall | null;
    /** Answers the call ringing here. */
    answer: (kind: CallKind) => Promise<void>;
    /** Declines the call ringing here. */
    decline: () => Promise<void>;
    /** Stops ringing here without declining (the others still ring). */
    dismiss: () => void;
    /** A call ringing for the user here, if any. */
    incoming: Call | null;
    /**
     * Invites a bot to a call, the user in it or not; rejects when it
     * can't. `projectHidden`: the bot doesn't see the project, which it
     * wasn't told of.
     */
    inviteBot: (
        place: ICallPlace,
        callId: string,
        invitation: IBotInvitation,
    ) => Promise<{ projectHidden: boolean }>;
    /** Joins a chat's call, or starts one. */
    join: (chatId: string, kind: CallKind) => Promise<void>;
    /**
     * Joins an event's call, or starts it. Why it can't is said (see
     * `notice`).
     */
    joinEvent: (event: IEventCall, kind: CallKind) => Promise<void>;
    /** The calls going on, by chat, as far as this tab knows. */
    ongoing: ReadonlyMap<string, Call>;
    /** Reads a chat's ongoing call (on opening it). */
    refresh: (chatId: string) => void;
    /**
     * Removes a bot (its `id` in the call's bots) from a call, or its
     * invitation; the user in the call or not. Rejects when it can't.
     */
    removeBot: (
        place: ICallPlace,
        callId: string,
        bot: string,
    ) => Promise<void>;
}

const CallsContext = React.createContext<ICallsValue>(defaultValue);
CallsContext.displayName = '@busypeople/ui/calls';

export default CallsContext;
