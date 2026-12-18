import { useCallback, useEffect, useState } from 'react';

import { relativeTime } from '@busypeople/lib/time/relative';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import type { DateTime } from 'luxon';

/** How often relative times are said again, by default. */
const TICK_MS = 15_000;

/**
 * Says how long ago (or until) a moment, in the user's language: "just
 * now", "a few seconds ago", "a minute ago", then "13 minutes ago"… Said
 * again every `tickMs` (15 s by default), so what's shown stays true.
 */
export default function useRelativeTime(
    tickMs = TICK_MS,
): (at: DateTime | string) => string {
    const { __, locale } = useI18N();
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), tickMs);
        return () => window.clearInterval(timer);
    }, [tickMs]);
    const luxon = locale?.luxonCode ?? 'en-US';
    return useCallback(
        (at: DateTime | string) =>
            relativeTime(at, {
                locale: luxon,
                // Never ahead of a moment just said (a clock read later).
                now: Math.max(now, Date.now()),
                words: {
                    aMinuteAgo: __('a minute ago'),
                    fewSecondsAgo: __('a few seconds ago'),
                    inAMinute: __('in a minute'),
                    inFewSeconds: __('in a few seconds'),
                    justNow: __('just now'),
                },
            }),
        [__, luxon, now],
    );
}
