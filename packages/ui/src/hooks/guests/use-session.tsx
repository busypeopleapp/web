import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import {
    guestAttemptsLeft,
    guestFailure,
    type GuestFailure,
    type IGuestInvitation,
    type IGuestSession,
    guestRetryIn,
    isFinalGuestFailure,
} from '@busypeople/lib/guests/client';
import type Storage from '@busypeople/lib/storage/Storage';
import useGuests from '@busypeople/ui/hooks/guests/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useStorage from '@busypeople/ui/hooks/storage/use';

/** Why something asked of the entry was refused. */
export interface IGuestRefusal {
    /** After a wrong code: how many more can be tried, if known. */
    attemptsLeft: null | number;
    failure: GuestFailure;
    /** A code asked too soon: the wait before another, in seconds. */
    retryIn?: null | number;
}

/** A guest's entry by a link: what it opens, and their session. */
export interface IGuestEntry {
    /**
     * Reads why a request made with the session failed: the end of the
     * visit, or of the session, then shows here.
     */
    fail: (message: string, error: unknown) => IGuestRefusal;
    /** Why the link opens nothing. */
    failure: GuestFailure | null;
    /** Null while loading, or with a `failure`. */
    invitation: IGuestInvitation | null;
    /** Reads the link again, after a failure. */
    retry: () => void;
    /** Sends a code: how long before another, in seconds, or why not. */
    sendCode: () => Promise<IGuestRefusal | number>;
    /** Null: a code is needed. */
    session: IGuestSession | null;
    /** Null once done. */
    setName: (name: string) => Promise<IGuestRefusal | null>;
    /** Opens the session with a code. Null once done. */
    verify: (code: string) => Promise<IGuestRefusal | null>;
}

const keyOf = (guest: string) => `guest-session-${guest}`;

/** Keeps a session as long as it lasts, for the guest's other links too. */
function keep(storage: Storage, guest: string, session: IGuestSession) {
    const ttl = (Date.parse(session.expires_at) - Date.now()) / 1000;
    storage.set(keyOf(guest), session.token, Math.max(0, Math.floor(ttl)));
}

/**
 * The entry of someone outside the workspace, by the link of a page or a
 * call: a code sent by email opens their session, asked once per browser
 * for an email and a workspace. It never touches a member's session (see
 * `GuestsProvider`). One link per mount: give the component a `key`.
 *
 * @param token - The link's token.
 */
export default function useGuestSession(token: string): IGuestEntry {
    const guests = useGuests();
    const storage = useStorage();
    const { getLogger } = useLogger();
    const [failure, setFailure] = React.useState<GuestFailure | null>(null);
    const [invitation, setInvitation] = React.useState<IGuestInvitation | null>(
        null,
    );
    const [session, setSession] = React.useState<IGuestSession | null>(null);
    const [tries, setTries] = React.useState(0);

    const log = React.useCallback(
        (message: string, err: unknown) =>
            getLogger('@busypeople/ui/hooks/guests/use-session').debug(
                message,
                describeError(err),
            ),
        [getLogger],
    );

    React.useEffect(() => {
        let current = true;
        const read = async () => {
            const found = await guests.getInvitation(token);
            const kept = storage.get<string>(keyOf(found.guest));
            let open: IGuestSession | null = null;
            if (kept) {
                try {
                    open = {
                        ...(await guests.readSession(token, kept)),
                        token: kept,
                    };
                } catch (err) {
                    if (guestFailure(err) !== 'session_over') throw err;
                    storage.delete(keyOf(found.guest));
                }
            }
            return { found, open };
        };
        read().then(
            ({ found, open }) => {
                if (!current) return;
                setInvitation(found);
                setSession(open);
            },
            (err: unknown) => {
                log('could not read the invitation', err);
                if (current) setFailure(guestFailure(err));
            },
        );
        return () => {
            current = false;
        };
    }, [guests, log, storage, token, /* effect dep */ tries]);

    /** What was refused; the end of the visit is kept as such. */
    const guest = invitation?.guest;
    const refused = React.useCallback(
        (message: string, err: unknown): IGuestRefusal => {
            log(message, err);
            const why = guestFailure(err);
            if (isFinalGuestFailure(why)) setFailure(why);
            if (why === 'session_over' && guest) {
                storage.delete(keyOf(guest));
                setSession(null);
            }
            return {
                attemptsLeft: guestAttemptsLeft(err),
                failure: why,
                retryIn: guestRetryIn(err),
            };
        },
        [guest, log, storage],
    );

    return {
        fail: refused,
        failure,
        invitation,
        retry: () => {
            setFailure(null);
            setInvitation(null);
            setTries((n) => n + 1);
        },
        sendCode: async () => {
            try {
                return (await guests.sendCode(token)).resend_in;
            } catch (err) {
                return refused('could not send a code', err);
            }
        },
        session,
        setName: async (name) => {
            if (!session)
                return { attemptsLeft: null, failure: 'session_over' };
            try {
                const identity = await guests.setName(
                    token,
                    session.token,
                    name,
                );
                setSession({ ...identity, token: session.token });
                return null;
            } catch (err) {
                return refused('could not save the name', err);
            }
        },
        verify: async (code) => {
            try {
                const opened = await guests.openSession(token, code);
                if (invitation) keep(storage, invitation.guest, opened);
                setSession(opened);
                return null;
            } catch (err) {
                return refused('code refused', err);
            }
        },
    };
}
