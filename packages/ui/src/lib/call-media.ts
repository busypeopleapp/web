import type { CutReply } from '@busypeople/lib/chats/bot-consents';
import {
    type IBotLeft,
    readBotLeftReason,
} from '@busypeople/lib/chats/call-bots';
import { type CallEndReason, readEndReason } from '@busypeople/lib/chats/calls';
import {
    type MediaSource,
    participantKey,
    readSource,
    readStreamId,
    readTrackId,
    SFU_GRACE_MS,
    SFU_MAX_FRAMES_PER_SECOND,
    SFU_PROTOCOL,
    sfuBackoff,
    sfuCloseAction,
} from '@busypeople/lib/chats/sfu';
import type { CallsrestCallAccessOutput as CallAccess } from '@busypeople/server/client/api';

/** Someone else's device in a call, as this browser receives it. */
export interface IRemoteMedia {
    device: string;
    /** `user/device`. */
    key: string;
    /** Their audio level, 0 (silence) to 127. */
    level: number;
    /** Sources they turned off. */
    muted: Partial<Record<MediaSource, boolean>>;
    /** Their shared screen, while its track is there (see `muted.screen`). */
    screen: MediaStream | null;
    /** Their audio and camera, as they come. */
    stream: MediaStream;
    user: string;
    /** Whether a camera track came. */
    video: boolean;
}

/**
 * Why a media session stopped for good:
 * - `ended`: the call ended;
 * - `full`: the call is full;
 * - `replaced`: another tab of this device took over;
 * - `revoked`: a guest's access was withdrawn;
 * - `token`: the token was refused: get a new one and connect again;
 * - `expired`: away past the grace time: join the call through the API
 *   again;
 * - `failed`: anything else (a bug, the SFU unreachable).
 */
export type MediaEnd =
    'ended' | 'expired' | 'failed' | 'full' | 'replaced' | 'revoked' | 'token';

export interface ICallMediaOptions {
    access: CallAccess;
    /** `audio` calls publish no video section at all. */
    kind: 'audio' | 'video';
    /**
     * This tab's microphone and camera now (null: listening only), read at
     * each connection: they may start later than the call.
     */
    local: () => MediaStream | null;
    /** This tab's sources that are off (or on), told once in the room. */
    muted?: Partial<Record<MediaSource, boolean>>;
    /**
     * Something changed for a bot of the call: what the API says of it and
     * of who it hears is to be read again. `left`: it is gone, and why.
     */
    onBotsChanged?: (left: IBotLeft | null) => void;
    /** Stopped for good (not after `leave`). */
    /**
     * `endReason`: why the call ended, when it did (`ended`: the close
     * reason the SFU gives, the call's `end_reason`).
     */
    onEnd: (reason: MediaEnd, endReason?: CallEndReason) => void;
    /** Everyone else's media, whenever it changes. */
    onRemote: (remote: IRemoteMedia[]) => void;
    /**
     * Someone else started sharing their screen, which stopped this tab's
     * (one screen per call): the session already stopped sending it.
     */
    onScreenTaken?: (by: { device: string; user: string }) => void;
    /** Reconnecting after a drop, or connected again. */
    onStatus: (status: 'connected' | 'reconnecting') => void;
    /** The screen this tab shares already, when coming back into a call. */
    screen?: MediaStreamTrack | null;
}

/** A media session in a call's room. */
export interface ICallMediaSession {
    /** Leaves the room (the API's leave is separate). */
    leave: () => void;
    /** A fresh token for the same room and device. */
    refresh: (token: string) => void;
    /**
     * Stops this person's audio to a bot, on all their devices, with the
     * last number known of their answers. `null`: not in the room, or its
     * server doesn't take it (see `takesRefusals`).
     */
    refuseAudio: (
        bot: string,
        answerNumber: number,
    ) => null | Promise<CutReply>;
    /** Which quality to receive of someone's camera. */
    setLayer: (
        user: string,
        device: string,
        quality: 'high' | 'low' | 'medium',
    ) => void;
    /** Turns one of this tab's sources off or on, for the others. */
    setMuted: (source: MediaSource, muted: boolean) => void;
    /**
     * Sends another microphone or camera track (another device, an effect
     * on or off) in place of the current one, without renegotiating.
     */
    setTrack: (
        source: 'audio' | 'video',
        track: MediaStreamTrack,
    ) => Promise<void>;
    /**
     * Shares a screen (a captured track), or stops (`null`). Sharing takes
     * the screen from whoever shared it in the call.
     */
    shareScreen: (track: MediaStreamTrack | null) => Promise<void>;
    /** The room's server takes `refuseAudio`. */
    readonly takesRefusals: boolean;
}

/** How a call's audio and video travel: through the SFU the API names. */
export interface ICallMedia {
    /**
     * Joins the room. Returns `null` when the call has no media (the API
     * gave no SFU).
     */
    connect: (options: ICallMediaOptions) => ICallMediaSession | null;
}

type Frame = Record<string, unknown> & { type: string };

const PING_MS = 20_000;
const JOIN_TIMEOUT_MS = 5_000;

/**
 * Camera simulcast: quarter, half and full resolution (320×180, 640×360
 * and 1280×720 from a 720p camera). Each layer is capped: the browser
 * fills the lower layers first, so an uncapped one would take the
 * bandwidth the next one needs to start.
 */
const CAMERA_ENCODINGS: RTCRtpEncodingParameters[] = [
    { maxBitrate: 150_000, rid: 'q', scaleResolutionDownBy: 4 },
    { maxBitrate: 500_000, rid: 'h', scaleResolutionDownBy: 2 },
    { maxBitrate: 1_500_000, rid: 'f' },
];

// VP8 first, H.264 as fallback, then whatever else the browser has.
function preferVideoCodecs(transceiver: RTCRtpTransceiver) {
    const capabilities = RTCRtpSender.getCapabilities?.('video')?.codecs;
    if (!capabilities || !transceiver.setCodecPreferences) return;
    const rank = (mime: string) =>
        mime === 'video/VP8' ? 0 : mime === 'video/H264' ? 1 : 2;
    try {
        transceiver.setCodecPreferences(
            [...capabilities].sort(
                (a, b) => rank(a.mimeType) - rank(b.mimeType),
            ),
        );
    } catch {
        // Some browsers refuse a reordering: their default order stays.
    }
}

/** One connection to a call's room, reconnecting within the grace time. */
class SfuSession implements ICallMediaSession {
    readonly takesRefusals: boolean;
    private attempt = 0;
    // The microphone's and camera's sections of the publish connection.
    private audioTransceiver: null | RTCRtpTransceiver = null;
    private cameraTransceiver: null | RTCRtpTransceiver = null;
    private drainTimer: ReturnType<typeof setTimeout> | undefined;
    // Reconnecting: since when, and how many tries.
    private droppedAt: null | number = null;
    // In the room: the SFU refuses any other frame before `join`.
    private joined = false;
    private joinTimer: ReturnType<typeof setTimeout> | undefined;
    private readonly muted: Partial<Record<MediaSource, boolean>>;
    private nextId = 0;
    private readonly options: ICallMediaOptions;
    private readonly pendingCandidates = {
        publish: [] as RTCIceCandidateInit[],
        subscribe: [] as RTCIceCandidateInit[],
    };
    private pingTimer: ReturnType<typeof setInterval> | undefined;
    private publish: RTCPeerConnection | null = null;
    private readonly queue: string[] = [];
    private readonly remote = new Map<string, IRemoteMedia>();
    private readonly replies = new Map<number, (frame: Frame) => void>();
    // The screen this tab shares, and its section of the publish
    // connection (the second video section, after the camera).
    private screenTrack: MediaStreamTrack | null;
    private screenTransceiver: RTCRtpTransceiver | null = null;
    private secondStarted = 0;
    // Frames sent this second, and those waiting for the next.
    private sentThisSecond = 0;
    private socket: WebSocket | null = null;
    private stopped = false;
    private subscribe: RTCPeerConnection | null = null;
    private token: string;

    constructor(options: ICallMediaOptions, token: string) {
        this.options = options;
        this.token = token;
        this.takesRefusals = !!options.access.sfu?.refuse_audio;
        this.muted = { ...options.muted };
        this.screenTrack = options.screen ?? null;
        this.open();
    }

    leave() {
        if (this.stopped) return;
        this.stopped = true;
        this.sendNow({ type: 'leave' });
        this.teardown(1000);
    }

    refresh(token: string) {
        this.token = token;
        this.send({ token, type: 'refresh' });
    }

    refuseAudio(bot: string, answerNumber: number) {
        if (!this.takesRefusals || !this.joined) return null;
        return this.request({
            answer_number: answerNumber,
            bot,
            type: 'refuse_audio',
        }).then((reply): CutReply | Promise<never> => {
            if (reply.type === 'audio_refused') {
                return Number(reply.answer_number) || 0;
            }
            if (reply.code === 'unknown_bot') return 'unknown_bot';
            // Not taken (too many frames…): as no reply, asked again.
            return new Promise<never>(() => undefined);
        });
    }

    setLayer(user: string, device: string, quality: 'high' | 'low' | 'medium') {
        this.send({ device, id: ++this.nextId, quality, type: 'layer', user });
    }

    setMuted(source: MediaSource, muted: boolean) {
        this.muted[source] = muted;
        this.send({ muted, source, type: 'mute' });
    }

    async setTrack(source: 'audio' | 'video', track: MediaStreamTrack) {
        const transceiver =
            source === 'audio' ? this.audioTransceiver : this.cameraTransceiver;
        // Not connected now: the next publish connection takes the
        // stream's tracks as they are.
        await transceiver?.sender.replaceTrack(track);
    }

    async shareScreen(track: MediaStreamTrack | null) {
        this.screenTrack = track;
        const pc = this.publish;
        if (!track) {
            // Stopped: nothing sent, and the others are told.
            this.muted.screen = true;
            await this.screenTransceiver?.sender.replaceTrack(null);
            this.send({ muted: true, source: 'screen', type: 'mute' });
            return;
        }
        this.muted.screen = false;
        if (this.screenTransceiver) {
            // Its section is there: the new capture in it, unmuted.
            await this.screenTransceiver.sender.replaceTrack(track);
            this.send({ muted: false, source: 'screen', type: 'mute' });
            return;
        }
        // A new section, offered again; while reconnecting, the next
        // publish connection carries it.
        if (!pc) return;
        // The room may still have it off, from an earlier share.
        this.send({ muted: false, source: 'screen', type: 'mute' });
        this.addScreen(pc, track);
        await this.offer(pc, false);
    }

    private async addCandidate(
        which: 'publish' | 'subscribe',
        candidate: RTCIceCandidateInit | null,
    ) {
        if (!candidate) return;
        const pc = which === 'publish' ? this.publish : this.subscribe;
        // Before its remote description, a candidate waits.
        if (!pc?.remoteDescription) {
            this.pendingCandidates[which].push(candidate);
            return;
        }
        await pc.addIceCandidate(candidate).catch(() => undefined);
    }

    // The screen's section: one encoding, forwarded at full quality.
    private addScreen(pc: RTCPeerConnection, track: MediaStreamTrack) {
        const transceiver = pc.addTransceiver(track, {
            direction: 'sendonly',
            streams: [new MediaStream([track])],
        });
        preferVideoCodecs(transceiver);
        this.screenTransceiver = transceiver;
    }

    private closeConnections() {
        this.joined = false;
        clearInterval(this.pingTimer);
        clearTimeout(this.joinTimer);
        clearTimeout(this.drainTimer);
        this.drainTimer = undefined;
        this.queue.length = 0;
        this.replies.clear();
        this.publish?.close();
        this.subscribe?.close();
        this.publish = null;
        this.subscribe = null;
        this.screenTransceiver = null;
        this.audioTransceiver = null;
        this.cameraTransceiver = null;
        this.pendingCandidates.publish.length = 0;
        this.pendingCandidates.subscribe.length = 0;
    }

    // Publish: microphone, then camera (simulcast), in that order.
    private async createPublish() {
        const pc = new RTCPeerConnection(this.iceConfig());
        this.publish = pc;
        const local = this.options.local();
        const audio = local?.getAudioTracks()[0];
        this.audioTransceiver = pc.addTransceiver(audio ?? 'audio', {
            direction: 'sendonly',
            streams: local ? [local] : [],
        });
        if (this.options.kind === 'video') {
            const camera = local?.getVideoTracks()[0];
            const transceiver = pc.addTransceiver(camera ?? 'video', {
                direction: 'sendonly',
                sendEncodings: CAMERA_ENCODINGS,
                streams: local ? [local] : [],
            });
            this.cameraTransceiver = transceiver;
            preferVideoCodecs(transceiver);
            // Sharing a screen when the connection was made again.
            if (this.screenTrack) this.addScreen(pc, this.screenTrack);
        }
        pc.onicecandidate = (e) =>
            this.send({
                candidate: e.candidate?.toJSON() ?? null,
                pc: 'publish',
                type: 'candidate',
            });
        // A network change: this connection's ICE restart is ours.
        pc.oniceconnectionstatechange = () => {
            if (pc.iceConnectionState === 'failed') {
                void this.offer(pc, true);
            }
        };
        await this.offer(pc, false);
    }

    // Subscribe: the SFU offers everyone else's tracks.
    private createSubscribe() {
        const pc = new RTCPeerConnection(this.iceConfig());
        this.subscribe = pc;
        pc.onicecandidate = (e) =>
            this.send({
                candidate: e.candidate?.toJSON() ?? null,
                pc: 'subscribe',
                type: 'candidate',
            });
        pc.ontrack = (e) => {
            const who = readStreamId(e.streams[0]?.id);
            if (!who) return;
            const entry = this.upsert(who.user, who.device);
            // As the SFU names it now: it reuses the sections of those who
            // left, whose track keeps its first id here.
            const source = readSource(
                readTrackId(pc.remoteDescription?.sdp, e.transceiver.mid) ??
                    e.track.id,
                e.track.kind,
            );
            // A shared screen: a tile of its own.
            if (source === 'screen') {
                entry.screen = new MediaStream([e.track]);
                e.track.onended = () => {
                    if (entry.screen?.getTracks().includes(e.track)) {
                        entry.screen = null;
                    }
                    this.emitRemote();
                };
                this.emitRemote();
                return;
            }
            if (!entry.stream.getTracks().includes(e.track)) {
                entry.stream.addTrack(e.track);
            }
            if (source !== 'audio') entry.video = true;
            e.track.onended = () => {
                entry.stream.removeTrack(e.track);
                entry.video = entry.stream.getVideoTracks().length > 0;
                this.emitRemote();
            };
            this.emitRemote();
        };
    }

    private drain() {
        if (this.drainTimer) return;
        const now = Date.now();
        if (now - this.secondStarted >= 1000) {
            this.secondStarted = now;
            this.sentThisSecond = 0;
        }
        while (
            this.queue.length &&
            this.sentThisSecond < SFU_MAX_FRAMES_PER_SECOND &&
            this.socket?.readyState === WebSocket.OPEN
        ) {
            this.socket.send(this.queue.shift()!);
            this.sentThisSecond++;
        }
        if (this.queue.length && this.socket?.readyState === WebSocket.OPEN) {
            this.drainTimer = setTimeout(
                () => {
                    this.drainTimer = undefined;
                    this.drain();
                },
                1000 - (now - this.secondStarted),
            );
        }
    }

    private emitRemote() {
        this.options.onRemote([...this.remote.values()].map((r) => ({ ...r })));
    }

    private async flushCandidates(which: 'publish' | 'subscribe') {
        const waiting = this.pendingCandidates[which].splice(0);
        for (const candidate of waiting) {
            await this.addCandidate(which, candidate);
        }
    }

    private iceConfig(): RTCConfiguration {
        return {
            bundlePolicy: 'max-bundle',
            iceServers: (this.options.access.ice_servers ?? []).map((s) => ({
                credential: s.credential,
                urls: s.urls,
                username: s.username,
            })),
        };
    }

    private async offer(pc: RTCPeerConnection, iceRestart: boolean) {
        const offer = await pc.createOffer({ iceRestart });
        await pc.setLocalDescription(offer);
        const answer = await this.request({
            sdp: offer.sdp,
            type: 'publish_offer',
        });
        if (pc !== this.publish) return;
        await pc.setRemoteDescription({
            sdp: String(answer.sdp),
            type: 'answer',
        });
        await this.flushCandidates('publish');
    }

    private onClose(code: number, closeReason = '') {
        this.closeConnections();
        if (this.stopped) return;
        const action = sfuCloseAction(code);
        if (action === 'done') return;
        if (action === 'reconnect') {
            this.droppedAt ??= Date.now();
            // Past the grace time: out of the room and of the call.
            if (Date.now() - this.droppedAt > SFU_GRACE_MS) {
                this.stop('expired');
                return;
            }
            this.options.onStatus('reconnecting');
            setTimeout(() => {
                if (!this.stopped) this.open();
            }, sfuBackoff(this.attempt++));
            return;
        }
        this.stop(
            action === 'bug'
                ? 'failed'
                : (action as Exclude<MediaEnd, 'expired' | 'failed'>),
            // The call ended: the SFU says why in the close reason.
            action === 'ended' ? readEndReason(closeReason) : undefined,
        );
    }

    private onFrame(frame: Frame) {
        if (typeof frame.re === 'number') {
            const reply = this.replies.get(frame.re);
            this.replies.delete(frame.re);
            reply?.(frame);
        }
        const user = frame.user as string;
        const device = frame.device as string;
        switch (frame.type) {
            case 'subscribe_offer':
                void this.onSubscribeOffer(String(frame.sdp));
                return;
            case 'candidate':
                void this.addCandidate(
                    frame.pc === 'publish' ? 'publish' : 'subscribe',
                    (frame.candidate as RTCIceCandidateInit | null) ?? null,
                );
                return;
            case 'participant_joined':
                this.upsert(user, device);
                this.emitRemote();
                return;
            case 'tracks':
                this.upsert(
                    user,
                    device,
                    frame.tracks as { muted?: boolean; source: MediaSource }[],
                );
                this.emitRemote();
                return;
            case 'muted': {
                const entry = this.upsert(user, device);
                entry.muted = {
                    ...entry.muted,
                    [frame.source as MediaSource]: !!frame.muted,
                };
                this.emitRemote();
                return;
            }
            case 'speaking': {
                const entry = this.remote.get(participantKey(user, device));
                if (!entry) return;
                entry.level = Number(frame.level) || 0;
                this.emitRemote();
                return;
            }
            case 'participant_left':
                this.remote.delete(participantKey(user, device));
                this.emitRemote();
                return;
            case 'bots_changed':
                this.options.onBotsChanged?.(
                    typeof frame.reason === 'string'
                        ? {
                              id: String(frame.bot),
                              reason: readBotLeftReason(frame.reason),
                          }
                        : null,
                );
                return;
            case 'screen_taken':
                this.screenTaken({ device, user });
                return;
        }
    }

    private onJoined(joined: Frame) {
        this.joined = true;
        this.droppedAt = null;
        this.attempt = 0;
        this.remote.clear();
        for (const p of (joined.participants as {
            device: string;
            tracks?: { muted?: boolean; source: MediaSource }[];
            user: string;
        }[]) ?? []) {
            this.upsert(p.user, p.device, p.tracks);
        }
        this.emitRemote();
        this.options.onStatus('connected');
        this.pingTimer = setInterval(
            () => this.send({ type: 'ping' }),
            PING_MS,
        );
        // Someone else shared their screen while away: theirs stays.
        const sharing = [...this.remote.values()].find(
            (r) => r.muted.screen === false,
        );
        if (this.screenTrack && sharing) this.screenTaken(sharing);
        // Turned off or on while away: said again, before the tracks.
        for (const [source, muted] of Object.entries(this.muted)) {
            if (muted !== undefined) {
                this.send({ muted, source, type: 'mute' });
            }
        }
        this.createSubscribe();
        void this.createPublish();
    }

    private async onSubscribeOffer(sdp: string) {
        const pc = this.subscribe;
        if (!pc) return;
        await pc.setRemoteDescription({ sdp, type: 'offer' });
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.send({ sdp: answer.sdp, type: 'subscribe_answer' });
        await this.flushCandidates('subscribe');
    }

    // The socket, then `join`, then both peer connections.
    private open() {
        const url = this.options.access.sfu!.url;
        const socket = new WebSocket(url, SFU_PROTOCOL);
        this.socket = socket;
        socket.onopen = () => {
            this.joinTimer = setTimeout(
                () => socket.close(4408),
                JOIN_TIMEOUT_MS,
            );
            void this.request({ token: this.token, type: 'join' }).then(
                (joined) => {
                    clearTimeout(this.joinTimer);
                    this.onJoined(joined);
                },
            );
        };
        socket.onmessage = (event) => {
            let frame: Frame;
            try {
                frame = JSON.parse(String(event.data)) as Frame;
            } catch {
                return;
            }
            this.onFrame(frame);
        };
        socket.onclose = (event) => this.onClose(event.code, event.reason);
    }

    private request(frame: Omit<Frame, 'id'>): Promise<Frame> {
        const id = ++this.nextId;
        return new Promise((resolve) => {
            this.replies.set(id, resolve);
            this.send({ ...frame, id } as unknown as Frame);
        });
    }

    // Someone else shares now: stop sending, without telling (the SFU
    // marked this screen muted).
    private screenTaken({ device, user }: { device: string; user: string }) {
        this.screenTrack = null;
        this.muted.screen = true;
        void this.screenTransceiver?.sender
            .replaceTrack(null)
            .catch(() => undefined);
        this.options.onScreenTaken?.({ device, user });
    }

    // At most 50 frames a second: the rest wait for the next second. Out
    // of the room, nothing waits: joining tells what is on and off.
    private send(frame: Frame) {
        if (!this.joined && frame.type !== 'join') return;
        this.queue.push(JSON.stringify(frame));
        this.drain();
    }

    private sendNow(frame: Frame) {
        if (this.socket?.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify(frame));
        }
    }

    private stop(reason: MediaEnd, endReason?: CallEndReason) {
        this.stopped = true;
        this.teardown();
        this.options.onEnd(reason, endReason);
    }

    private teardown(code?: number) {
        this.closeConnections();
        const socket = this.socket;
        this.socket = null;
        if (socket && socket.readyState <= WebSocket.OPEN) {
            socket.onclose = null;
            socket.close(code);
        }
    }

    private upsert(
        user: string,
        device: string,
        tracks?: { muted?: boolean; source: MediaSource }[],
    ): IRemoteMedia {
        const key = participantKey(user, device);
        let entry = this.remote.get(key);
        if (!entry) {
            entry = {
                device,
                key,
                level: 0,
                muted: {},
                screen: null,
                stream: new MediaStream(),
                user,
                video: false,
            };
            this.remote.set(key, entry);
        }
        if (tracks) {
            entry.muted = Object.fromEntries(
                tracks.map((t) => [t.source, !!t.muted]),
            );
        }
        return entry;
    }
}

/**
 * The media of calls, through the SFU of the call's access: one signaling
 * socket and two peer connections (this tab's tracks out, everyone else's
 * in). A call without an SFU has no media.
 */
export function createCallMedia(): ICallMedia {
    return {
        connect: (options) =>
            options.access.sfu
                ? new SfuSession(options, options.access.sfu.token)
                : null,
    };
}
