import * as React from 'react';

import {
    type GuestDecision,
    type GuestFailure,
    guestNoteError,
    type IGuestPage,
} from '@busypeople/lib/guests/client';
import useGuests from '@busypeople/ui/hooks/guests/use';
import type { IGuestEntry } from '@busypeople/ui/hooks/guests/use-session';
import useAppState from '@busypeople/ui/hooks/transport/use-app-state';
import {
    type IRichTextEditorFiles,
    RichTextEditorUploadError,
} from '@busypeople/ui/lib/rich-text-files';

/** How often a newer version is looked for. */
const CHECK_MS = 60_000;

/** Why a decision on the page was refused. */
export interface IGuestDecisionRefusal {
    failure: GuestFailure;
    /** What is wrong with the note, when that is why. */
    note?: string;
}

interface IUseGuestPageOptions {
    checkEvery?: number;
    /** The entry's (see `useGuestSession`), told of every failure. */
    fail: IGuestEntry['fail'];
    /** The session's token. */
    session: string;
    /** The link's token. */
    token: string;
}

/**
 * A page shared with someone outside the workspace: its latest saved
 * version, read once. A newer one is only told of: the text never changes
 * while it's read.
 */
export default function useGuestPage({
    checkEvery = CHECK_MS,
    fail,
    session,
    token,
}: IUseGuestPageOptions) {
    const guests = useGuests();
    const { appState } = useAppState();
    const [page, setPage] = React.useState<IGuestPage | null>(null);
    const [failure, setFailure] = React.useState<GuestFailure | null>(null);
    const [latest, setLatest] = React.useState(0);

    /** Reads the latest version: whether it's there. */
    const load = React.useCallback(async () => {
        setFailure(null);
        try {
            const next = await guests.getPage(token, session);
            // Only told of this version: the decision on the one read
            // before is kept, to say it was on an earlier one.
            setPage((was) => ({
                ...next,
                approval: next.approval ?? was?.approval ?? null,
            }));
            setLatest(next.version);
            return true;
        } catch (err) {
            setFailure(fail('could not read the page', err).failure);
            return false;
        }
    }, [fail, guests, session, token]);
    React.useEffect(() => {
        void load();
    }, [load]);

    const shown = page !== null;
    React.useEffect(() => {
        if (!shown) return;
        const check = async () => {
            if (!appState.visible()) return;
            try {
                setLatest(await guests.getPageVersion(token, session));
            } catch (err) {
                // Withdrawn meanwhile: the entry says so. Else, next time.
                fail('could not check the version of the page', err);
            }
        };
        const timer = setInterval(() => void check(), checkEvery);
        const stopVisible = appState.on('visible', () => void check());
        return () => {
            clearInterval(timer);
            stopVisible();
        };
    }, [appState, checkEvery, fail, guests, session, shown, token]);

    /**
     * Decides on the version shown: null once done, else why not. A newer
     * one is shown in its place (`changed`).
     */
    const version = page?.version;
    const decide = React.useCallback(
        async (
            decision: GuestDecision,
            note: null | string,
        ): Promise<IGuestDecisionRefusal | null> => {
            if (version === undefined) return { failure: 'failed' };
            try {
                const approval = await guests.decidePage(token, session, {
                    decision,
                    note,
                    version,
                });
                setPage((p) => p && { ...p, approval });
                return null;
            } catch (err) {
                const { failure: why } = fail(
                    'could not decide on the page',
                    err,
                );
                if (why === 'cannot_approve') {
                    setPage((p) => p && { ...p, can_approve: false });
                }
                // Not read: the same version is still there, try again.
                if (why === 'changed' && !(await load())) {
                    return { failure: 'failed' };
                }
                return { failure: why, note: guestNoteError(err) ?? undefined };
            }
        },
        [fail, guests, load, session, token, version],
    );

    const files = React.useMemo<IRichTextEditorFiles>(
        () => ({
            download: (id) => guests.downloadPageFile(token, session, id),
            upload: () => Promise.reject(new RichTextEditorUploadError()),
        }),
        [guests, session, token],
    );

    return {
        decide,
        /** Why the page couldn't be read. */
        failure,
        /** The page's own files. */
        files,
        load,
        /** A version newer than the one shown was saved. */
        newer: page !== null && latest > page.version,
        page,
    };
}
