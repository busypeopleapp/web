import React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';

/** The `user.updated` frame's data: the values after the change. */
interface IUserUpdated {
    locale?: string;
    time_zone?: null | string;
    user?: string;
}

/**
 * Follows the current user's changes made elsewhere (another tab, an
 * admin): the `user.updated` realtime frame (time zone, language), read
 * again when some were missed. Call it under a `RealtimeProvider`.
 */
export default function useUserUpdates() {
    const { subscribe } = useRealtime();
    const { updateUser, user } = useAuth();
    const { sessions } = useAPI();
    const { getLogger } = useLogger();
    const userId = user?.id;
    React.useEffect(
        () =>
            subscribe((frame) => {
                if (frame.type !== 'user.updated') return;
                const data = frame.data as IUserUpdated | undefined;
                if (!data || data.user !== userId) return;
                updateUser({
                    ...(data.locale !== undefined && { locale: data.locale }),
                    ...(data.time_zone !== undefined && {
                        time_zone: data.time_zone,
                    }),
                });
            }),
        [subscribe, updateUser, userId],
    );
    // Not the auth's `reload`: it signs out when the request fails, as it
    // may just after a cut.
    useMissedChanges(() => {
        if (!userId) return;
        sessions
            .sessionsGet()
            .then(({ data: { user: read } }) => {
                if (read?.id !== userId) return;
                updateUser({
                    locale: read.locale,
                    time_zone: read.time_zone,
                });
            })
            .catch((err: unknown) =>
                getLogger('@busypeople/ui/hooks/auth:use-user-updates').debug(
                    'could not read the user again',
                    describeError(err),
                ),
            );
    });
}
