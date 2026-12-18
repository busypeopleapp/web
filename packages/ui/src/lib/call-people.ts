import { participantKey } from '@busypeople/lib/chats/sfu';
import type { ICallInSession } from '@busypeople/ui/hooks/calls/context';

/** Someone else's device in the user's call. */
interface ICallOther {
    device: string;
    /** `user/device`. */
    key: string;
    /** Their audio level, 0 (silence) to 127. */
    level: number;
    /** Their audio and camera (none: in the call, no media yet). */
    stream?: MediaStream;
    user: string;
    /** Their camera is on. */
    video: boolean;
}

/**
 * Everyone else in a call: with their media once it comes, else in the
 * call on the API without media yet.
 */
export function callOthers(
    { call, remote }: Pick<ICallInSession, 'call' | 'remote'>,
    me: string | undefined,
): ICallOther[] {
    return [
        ...remote.map((r) => ({
            device: r.device,
            key: r.key,
            level: r.level,
            stream: r.stream,
            user: r.user,
            video: r.video && !r.muted.video,
        })),
        ...call.participants
            .filter(
                (p) =>
                    !p.left_at &&
                    p.user !== me &&
                    !remote.some(
                        (r) => r.user === p.user && r.device === p.device,
                    ),
            )
            .map((p) => ({
                device: p.device,
                key: participantKey(p.user, p.device),
                level: 0,
                user: p.user,
                video: false,
            })),
    ];
}
