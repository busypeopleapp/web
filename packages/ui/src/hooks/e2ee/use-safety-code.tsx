import React from 'react';

import { fromBase64 } from '@busypeople/lib/e2ee/bytes';
import { safetyCode } from '@busypeople/lib/e2ee/safety';
import { describeError } from '@busypeople/lib/error/describe';
import type { E2eeVerificationsOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useLogger from '@busypeople/ui/hooks/logger/use';

/** Result of {@link useSafetyCode}. */
interface IUseSafetyCode {
    /** The 60 digits both people compare; absent until known. */
    code?: string;
    /** Verified once, but their identity changed since: verify again. */
    lapsed: boolean;
    /** Still reading. */
    loading: boolean;
    /** They (or the user) have no identity: nothing to compare yet. */
    missing: boolean;
    /** Removes the mark. */
    unverify: () => Promise<void>;
    /** The user marked their current identity verified. */
    verified: boolean;
    /** Marks their current identity verified, after comparing codes. */
    verify: () => Promise<void>;
}

/**
 * Told when the user marks or unmarks someone, so that every reader of a
 * mark (badges, dialogs) reads it again.
 */
const marked = new EventTarget();

/** How long the user's marks are shared before being read again. */
const MARKS_TTL_MS = 30_000;

/**
 * The user's marks, read once for every reader (a member list's badges);
 * read again once old, after a change, or when `fresh`.
 */
let marks: {
    at: number;
    list: Promise<E2eeVerificationsOutput['list']>;
    user: string;
} | null = null;

function readMarks(
    api: ReturnType<typeof useAPI>['e2ee'],
    user: string,
    fresh: boolean,
): Promise<E2eeVerificationsOutput['list']> {
    if (
        !fresh &&
        marks?.user === user &&
        Date.now() - marks.at < MARKS_TTL_MS
    ) {
        return marks.list;
    }
    const list = api.e2eeVerificationsGet().then((res) => res.data.list);
    const entry = { at: Date.now(), list, user };
    marks = entry;
    // A failed read isn't kept.
    list.catch(() => {
        if (marks === entry) marks = null;
    });
    return list;
}

/**
 * Checking someone's identity: the safety code the two people compare
 * (computed here, exactly as the server's reference), and whether the user
 * verified them. A mark is for an identity version: a new identity lapses
 * it. Without a `peer`, it stays loading. Marking or unmarking someone
 * here updates every reader at once; a new `refresh` reads it again
 * (marked on another device).
 */
export default function useSafetyCode(
    peer?: string,
    refresh = 0,
): IUseSafetyCode {
    const { e2ee: api } = useAPI();
    const { user } = useAuth();
    const { getSecrets, status } = useE2EE();
    const { getLogger } = useLogger();
    const [state, setState] = React.useState<{
        code?: string;
        lapsed: boolean;
        loading: boolean;
        missing: boolean;
        verified: boolean;
        version?: number;
    }>({ lapsed: false, loading: true, missing: false, verified: false });
    const [round, setRound] = React.useState(0);
    const me = user?.id;
    // The `refresh` last read: a new one reads the marks again.
    const readRefresh = React.useRef(refresh);

    React.useEffect(() => {
        const again = () => setRound((r) => r + 1);
        marked.addEventListener('change', again);
        return () => marked.removeEventListener('change', again);
    }, []);

    React.useEffect(() => {
        // No one to compare with (not a direct chat…): nothing to read.
        if (!me || !peer || status === 'loading') return;
        let cancelled = false;
        (async () => {
            const secrets = await getSecrets();
            let theirs;
            try {
                theirs = (await api.e2eeUsersUserIdIdentityGet(peer)).data;
            } catch {
                theirs = null;
            }
            if (!secrets || !theirs) {
                if (!cancelled) {
                    setState({
                        lapsed: false,
                        loading: false,
                        missing: true,
                        verified: false,
                    });
                }
                return;
            }
            const fresh = refresh !== readRefresh.current;
            readRefresh.current = refresh;
            const mark = (await readMarks(api, me, fresh)).find(
                (m) => m.peer === peer,
            );
            const code = safetyCode(
                me,
                secrets.identity.publicKey,
                peer,
                fromBase64(theirs.signing_key),
            );
            if (cancelled) return;
            setState({
                code,
                lapsed: !!mark?.changed,
                loading: false,
                missing: false,
                verified: !!mark && !mark.changed,
                version: theirs.version,
            });
        })().catch((err: unknown) => {
            getLogger('@busypeople/ui/hooks/e2ee:safety').debug(
                'could not compute a safety code',
                { peer, ...describeError(err) },
            );
            if (!cancelled) {
                setState((s) => ({ ...s, loading: false, missing: true }));
            }
        });
        return () => {
            cancelled = true;
        };
    }, [
        api,
        getLogger,
        getSecrets,
        me,
        peer,
        /* effect dep */ round,
        /* effect dep */ refresh,
        status,
    ]);

    const verify = async () => {
        if (state.version === undefined || !peer) return;
        await api.e2eeVerificationsUserIdPut(peer, { version: state.version });
        marks = null;
        marked.dispatchEvent(new Event('change'));
    };

    const unverify = async () => {
        if (!peer) return;
        await api.e2eeVerificationsUserIdDelete(peer);
        marks = null;
        marked.dispatchEvent(new Event('change'));
    };

    return {
        code: state.code,
        lapsed: state.lapsed,
        loading: state.loading,
        missing: state.missing,
        unverify,
        verified: state.verified,
        verify,
    };
}
