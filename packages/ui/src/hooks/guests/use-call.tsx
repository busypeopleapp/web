import * as React from 'react';

import { guestCallWait, type IGuestCall } from '@busypeople/lib/guests/call';
import {
    guestFailure,
    type GuestFailure,
    isFinalGuestFailure,
    isNamedGuestFailure,
} from '@busypeople/lib/guests/client';
import type { CallKind } from '@busypeople/ui/hooks/calls/context';
import useCallSession, {
    type ICallSession,
    type ICallTransport,
} from '@busypeople/ui/hooks/calls/use-session';
import useGuests from '@busypeople/ui/hooks/guests/use';
import type { IGuestEntry } from '@busypeople/ui/hooks/guests/use-session';
import { callRefusal } from '@busypeople/ui/lib/call-notices';

/** Where this tab keeps the guest's call, for a reload. */
const CALL_KEY = 'busypeople-guest-call';

/** In the call, who is in it is read again this often. */
const PEOPLE_MS = 30_000;

/** The link's call: a guest's session opens nothing else. */
type LinkCall = Record<string, never>;
const LINK_CALL: LinkCall = {};

type Prepared = NonNullable<
    Awaited<ReturnType<ICallSession<LinkCall>['prepare']>>
>;

/**
 * Where the guest is, out of the call: `idle`, `choosing` their devices,
 * or `waiting` to be let in with them.
 */
export type GuestCallStep = 'choosing' | 'idle' | 'waiting';

interface IUseGuestCallOptions {
    /** The entry's (see `useGuestSession`), told of every failure. */
    fail: IGuestEntry['fail'];
    /** Who they are in the call: the invitation's `guest`. */
    guest: string;
    /** The session's token. */
    session: string;
    /** The link's token. */
    token: string;
}

/**
 * The call someone outside the workspace is invited to: where it stands,
 * read again until they are in it, and being in it. Their devices chosen,
 * they get in on their own once a member is there.
 */
export default function useGuestCall({
    fail,
    guest,
    session,
    token,
}: IUseGuestCallOptions) {
    const guests = useGuests();
    const [status, setStatus] = React.useState<IGuestCall | null>(null);
    const [failure, setFailure] = React.useState<GuestFailure | null>(null);
    const [step, setStep] = React.useState<GuestCallStep>('idle');
    // Moves after each read, whatever it gave: the next one is planned.
    const [reads, setReads] = React.useState(0);

    // A request about the bots failed: it only ends the visit, or the
    // session, when it says so itself.
    const failBots = React.useCallback(
        async <R,>(request: Promise<R>): Promise<R> => {
            try {
                return await request;
            } catch (err) {
                if (isNamedGuestFailure(err)) {
                    fail('could not read or answer the bots of the call', err);
                }
                throw err;
            }
        },
        [fail],
    );

    const transport = React.useMemo<ICallTransport<LinkCall>>(
        () => ({
            bots: {
                answer: (_target, _callId, bot, answer) =>
                    failBots(guests.answerBot(token, session, bot, answer)),
                consents: () => failBots(guests.getBotConsents(token, session)),
                // The visit or the session over: nothing left to answer.
                isGone: (err) => {
                    if (!isNamedGuestFailure(err)) return false;
                    const why = guestFailure(err);
                    return (
                        why === 'bot_gone' ||
                        why === 'session_over' ||
                        isFinalGuestFailure(why)
                    );
                },
                read: async (_target, callId) => {
                    const { call } = await failBots(
                        guests.getCall(token, session),
                    );
                    return call?.id === callId ? call : null;
                },
            },
            join: async (_target, callId, device) => {
                try {
                    // The call kept in this tab may be another link's.
                    const { call } = await guests.getCall(token, session);
                    if (call?.id !== callId) throw new Error('another call');
                    return await guests.joinCall(token, session, device);
                } catch (err) {
                    fail('could not get back into the call', err);
                    throw err;
                }
            },
            leave: (_target, _callId, device) =>
                guests.leaveCall(token, session, device),
        }),
        [fail, failBots, guests, session, token],
    );
    const calls = useCallSession<LinkCall>({
        me: guest,
        ready: true,
        storageKey: CALL_KEY,
        transport,
    });
    const {
        active,
        clearNotice,
        device,
        discard,
        enter,
        notice,
        prepare,
        say,
        update,
    } = calls;

    const load = React.useCallback(async () => {
        try {
            setStatus(await guests.getCall(token, session));
            setFailure(null);
        } catch (err) {
            setFailure(fail('could not read the call', err).failure);
        } finally {
            setReads((n) => n + 1);
        }
    }, [fail, guests, session, token]);

    // Out of the call: read at once, then when it may have changed.
    const inCall = !!active;
    React.useEffect(() => {
        if (!inCall) void load();
    }, [inCall, load]);
    React.useEffect(() => {
        if (inCall || !status) return;
        const timer = setTimeout(
            () => void load(),
            guestCallWait(status, Date.now()),
        );
        return () => clearTimeout(timer);
    }, [inCall, load, /* effect dep */ reads, status]);

    // In it: who is, read again as people come and go.
    const people = active?.remote
        .map((r) => r.key)
        .sort()
        .join(' ');
    React.useEffect(() => {
        if (people === undefined) return;
        const read = () =>
            guests.getCall(token, session).then(
                ({ call }) => {
                    if (call) update(call, false);
                },
                (err: unknown) =>
                    // Access lost: the entry says so.
                    void fail('could not read who is in the call', err),
            );
        void read();
        const timer = setInterval(() => void read(), PEOPLE_MS);
        return () => clearInterval(timer);
    }, [fail, guests, /* effect dep */ people, session, token, update]);

    // The devices chosen, until in the call with them.
    const chosen = React.useRef<null | { kind: CallKind; prepared: Prepared }>(
        null,
    );
    const entering = React.useRef(false);
    const getIn = React.useCallback(async () => {
        const ready = chosen.current;
        if (!ready || entering.current) return;
        entering.current = true;
        const gaveUp = () => chosen.current !== ready;
        try {
            const access = await guests.joinCall(token, session, device);
            const { kind } = access.call;
            let { prepared }: { prepared: null | Prepared } = ready;
            // Asked for before the call was there: as it turns out to be.
            if (!gaveUp() && kind !== ready.kind) {
                prepared = await prepare(kind, false);
                if (gaveUp()) discard();
            }
            if (gaveUp() || !prepared) {
                void guests
                    .leaveCall(token, session, device)
                    .catch(() => undefined);
                return;
            }
            chosen.current = null;
            enter(LINK_CALL, kind, access, prepared);
            setStep('idle');
        } catch (err) {
            const { failure: why } = fail('could not join the call', err);
            // Not yet, after all: the next read tries again.
            if (why === 'call_early' || why === 'call_waiting' || gaveUp()) {
                return;
            }
            chosen.current = null;
            discard();
            setStep('idle');
            say(why === 'call_full' ? { kind: 'full' } : callRefusal(err));
        } finally {
            entering.current = false;
        }
    }, [device, discard, enter, fail, guests, prepare, say, session, token]);
    React.useEffect(() => {
        if (step === 'waiting' && status?.state === 'open') void getIn();
    }, [getIn, status, step]);

    const kind = status?.call?.kind ?? 'video';
    const join = React.useCallback(async () => {
        clearNotice();
        setStep('choosing');
        const prepared = await prepare(kind, true);
        if (!prepared) {
            setStep('idle');
            return;
        }
        chosen.current = { kind, prepared };
        setStep('waiting');
    }, [clearNotice, kind, prepare]);

    const giveUp = React.useCallback(() => {
        chosen.current = null;
        discard();
        setStep('idle');
    }, [discard]);

    return {
        calls,
        /** Why the call couldn't be read, when nothing is known of it. */
        failure: status ? null : failure,
        /** Waits no more. */
        giveUp,
        /** Chooses the devices, then gets in once it's possible. */
        join,
        load,
        /** Why they are out of the call, if not on their own. */
        notice,
        status,
        step,
    };
}
