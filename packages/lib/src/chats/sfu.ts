/** The WebSocket subprotocol of the SFU's signaling. */
export const SFU_PROTOCOL = 'busypeople-sfu.v1';
/** A dropped session may come back this long and still be in the room. */
export const SFU_GRACE_MS = 10_000;
/** The SFU takes at most this many frames a second from a session. */
export const SFU_MAX_FRAMES_PER_SECOND = 50;

/** A source of media in a call. */
export type MediaSource = 'audio' | 'screen' | 'video';

/** One device of someone in a call: `user/device`, as the SFU names it. */
export function participantKey(user: string, device: string): string {
    return `${user}/${device}`;
}

/**
 * A forwarded stream's id (`user/device`, from its msid) read back; `null`
 * if it isn't one.
 */
export function readStreamId(
    id: string | undefined,
): { device: string; user: string } | null {
    if (!id) return null;
    const at = id.indexOf('/');
    if (at <= 0 || at === id.length - 1) return null;
    return { device: id.slice(at + 1), user: id.slice(0, at) };
}

/** A forwarded track's source, from its msid track id, else its kind. */
export function readSource(trackId: string, kind: string): MediaSource {
    if (trackId === 'audio' || trackId === 'video' || trackId === 'screen') {
        return trackId;
    }
    return kind === 'audio' ? 'audio' : 'video';
}

/**
 * The track id a session description gives a media section (`mid`), if it
 * does. Unlike the browser's own `track.id`, which stays the first one the
 * section had, it follows the section when it is reused for another track.
 */
export function readTrackId(
    sdp: string | undefined,
    mid: null | string,
): string | undefined {
    if (!sdp || mid === null) return undefined;
    const section = sdp
        .split(/\r?\nm=/)
        .slice(1)
        .map((s) => s.split(/\r?\n/))
        .find((lines) => lines.includes(`a=mid:${mid}`));
    return section?.find((line) => line.startsWith('a=msid:'))?.split(' ')[1];
}

/**
 * What a closed signaling socket means for the browser:
 * - `done`: it left (1000);
 * - `reconnect`: join again with the same device, within the grace time;
 * - `token`: get a new token from the API's join, then reconnect;
 * - `replaced`: another session of the device (a tab) took over: stop;
 * - `ended`: the call ended: leave the call UI;
 * - `full`: the call is full: tell the user;
 * - `revoked`: a guest's access was withdrawn: stop, don't reconnect;
 * - `bug`: a bad frame: give up.
 */
export type SfuCloseAction =
    | 'bug'
    | 'done'
    | 'ended'
    | 'full'
    | 'reconnect'
    | 'replaced'
    | 'revoked'
    | 'token';

export function sfuCloseAction(code: number): SfuCloseAction {
    switch (code) {
        case 1000:
            return 'done';
        case 4400:
            return 'bug';
        case 4401:
            return 'token';
        case 4403:
            return 'revoked';
        case 4409:
            return 'replaced';
        case 4410:
            return 'ended';
        case 4413:
            return 'full';
        default:
            // 1001 restarting, 1006 dropped, 1011 failure, 4408 timeout.
            return 'reconnect';
    }
}

/** How long to wait before the reconnection `attempt` (0, 1, 2…). */
export function sfuBackoff(attempt: number): number {
    return Math.min(500 * 2 ** attempt, 4_000);
}

/** Connected this long, a session is steady: refusals count from none. */
export const SFU_STEADY_MS = 10_000;
/** Tokens refused in a row before giving up on the call. */
const MAX_REFUSED_TOKENS = 5;

/**
 * How long to wait before asking for a new token, once `refused` (1, 2…)
 * were in a row: at once the first time, then longer and longer. `null`:
 * give up.
 */
export function tokenRetryWait(refused: number): null | number {
    if (refused > MAX_REFUSED_TOKENS) return null;
    return refused <= 1 ? 0 : sfuBackoff(refused - 2);
}

/** The video quality to receive of a tile: large high, thumbnails low. */
export function layerFor(
    featured: boolean,
    thumbnail: boolean,
): 'high' | 'low' | 'medium' {
    if (featured) return 'high';
    return thumbnail ? 'low' : 'medium';
}

/** A shared screen's tile key: its device's (`user/device`), marked. */
export function screenKey(key: string): string {
    return `${key}#screen`;
}

/** The tile of the user's own camera, pinned large in the big window. */
export const SELF_TILE = 'self';
