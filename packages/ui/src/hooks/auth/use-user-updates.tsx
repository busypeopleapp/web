import React from 'react';

import useAuth from '@busypeople/ui/hooks/auth/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';

/** The `user.updated` frame's data: the values after the change. */
interface IUserUpdated {
    locale?: string;
    time_zone?: null | string;
    user?: string;
}

/**
 * Follows the current user's changes made elsewhere (another tab, an
 * admin): the `user.updated` realtime frame (time zone, language). Call it under a
 * `RealtimeProvider`.
 */
export default function useUserUpdates() {
    const { subscribe } = useRealtime();
    const { updateUser, user } = useAuth();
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
}
