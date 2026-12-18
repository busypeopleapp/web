import React from 'react';

import type { UsersPatchMeInputLocaleEnum } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';

/** Whether this browser already settled the user's language with the server. */
const syncedKey = (user: string) => `busypeople-locale-synced:${user}`;

/**
 * Keeps the interface's language and the user's one on the server alike:
 * - the first time on this browser, the language chosen here goes to the
 *   server (it was never sent before);
 * - then the server's wins: a change from another device or tab (the
 *   `user.updated` frame) applies here.
 */
export default function useLocaleSync() {
    const { locale, setLocale } = useI18N();
    const { updateUser, user } = useAuth();
    const { users: api } = useAPI();
    const { getLogger } = useLogger();
    const userId = user?.id;
    const serverLocale = user?.locale;
    // Read, not followed: only the server's value moves this (the
    // provider's functions change at every render).
    const current = React.useRef({ api, getLogger, setLocale, updateUser });
    current.current = { api, getLogger, setLocale, updateUser };
    const here = React.useRef(locale.code);
    here.current = locale.code;

    React.useEffect(() => {
        if (!userId || !serverLocale) return;
        let synced = false;
        try {
            synced = localStorage.getItem(syncedKey(userId)) === '1';
            localStorage.setItem(syncedKey(userId), '1');
        } catch {
            // Settled again next time.
        }
        const code = here.current;
        const { api, getLogger, setLocale, updateUser } = current.current;
        if (serverLocale === code) return;
        if (synced) {
            setLocale(serverLocale);
            return;
        }
        // Said at once, so a later read of the user doesn't undo it.
        updateUser({ locale: code });
        api.usersMePatch({ locale: code as UsersPatchMeInputLocaleEnum }).catch(
            (err: unknown) =>
                getLogger('@busypeople/ui/hooks/auth:locale').debug(
                    'could not save the language',
                    { error: String(err) },
                ),
        );
    }, [serverLocale, userId]);
}

/**
 * Changes the interface's language and saves it as the user's: it then
 * follows them on every device, and the server writes in it.
 */
export function useSetUserLocale() {
    const { setLocale } = useI18N();
    const { updateUser, user } = useAuth();
    const { users: api } = useAPI();
    const { getLogger } = useLogger();
    return (code: string) => {
        setLocale(code);
        if (!user) return;
        updateUser({ locale: code });
        api.usersMePatch({ locale: code as UsersPatchMeInputLocaleEnum }).catch(
            (err: unknown) =>
                getLogger('@busypeople/ui/hooks/auth:locale').debug(
                    'could not save the language',
                    { error: String(err) },
                ),
        );
    };
}
