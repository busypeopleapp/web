import { useCallback } from 'react';

import { getRetryAfter } from '@busypeople/lib/http/retry-after';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * Says a request was refused for too many attempts (`429 RateLimit`), and
 * when to try again, from its `Retry-After`: "Try again in 30 seconds",
 * "in 5 minutes"; "Wait a minute" when the answer doesn't say.
 */
export default function useRateLimitMessage(): (error: unknown) => string {
    const { __, __n } = useI18N();
    return useCallback(
        (error: unknown) => {
            const seconds = getRetryAfter(error);
            if (seconds === null) {
                return __('Too many attempts. Wait a minute, then try again.');
            }
            if (seconds < 60) {
                return __n(
                    'Too many attempts. Try again in %d second.',
                    'Too many attempts. Try again in %d seconds.',
                    seconds,
                    seconds,
                );
            }
            const minutes = Math.ceil(seconds / 60);
            return __n(
                'Too many attempts. Try again in %d minute.',
                'Too many attempts. Try again in %d minutes.',
                minutes,
                minutes,
            );
        },
        [__, __n],
    );
}
