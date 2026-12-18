import * as React from 'react';

import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberDisplayName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { DateTime } from 'luxon';

/**
 * Home's title and description: "Good afternoon, Ada", then the date and
 * time where the user is, moving on every minute.
 */
export function useGreeting(): { hello: string; today: string } {
    const { __, locale } = useI18N();
    const zone = useTimeZone();
    const { user } = useAuth();
    const { workspace } = useWorkspace();
    const { workspaces: api } = useAPI();
    const members = useMembers(api, workspace?.id, user ? [user.id] : []);
    const displayName = useMemberDisplayName();
    const [tick, setTick] = React.useState(() => DateTime.now());
    React.useEffect(() => {
        const timer = setInterval(() => setTick(DateTime.now()), 60_000);
        return () => clearInterval(timer);
    }, []);
    const now = tick.setZone(zone).setLocale(locale.luxonCode);
    const me = user ? members[user.id] : null;
    const who = me ? displayName(me) : '';
    const hello =
        now.hour < 12
            ? __('Good morning, %s', who)
            : now.hour < 18
              ? __('Good afternoon, %s', who)
              : __('Good evening, %s', who);
    const today = `${now.toLocaleString({
        day: 'numeric',
        month: 'long',
        weekday: 'long',
    })} · ${now.toLocaleString(DateTime.TIME_SIMPLE)}`;
    return { hello, today };
}
