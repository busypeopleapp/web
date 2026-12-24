import {
    getRetryIn,
    getServiceErrorDetail,
    isRateLimitError,
} from '@busypeople/lib/error/service.error';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import { DateTime } from 'luxon';

/**
 * Says why an invitation could not be sent again. Less than an hour after
 * the last one, tells when the next can be, on the user's clock: the
 * server only knows the time zone of their profile, not the device's. The
 * message of a server that doesn't tell the wait is kept.
 */
export function useInvitationRefusal(): (error: unknown) => string {
    const { __, locale } = useI18N();
    const zone = useTimeZone();
    return (error) => {
        if (!isRateLimitError(error)) {
            return __('The invitation could not be sent.');
        }
        const seconds = getRetryIn(error);
        if (seconds === null) {
            return (
                getServiceErrorDetail(error) ??
                __('An invitation can be resent once an hour.')
            );
        }
        return __(
            'An invitation can be sent once an hour: next one from %s.',
            DateTime.now()
                .setZone(zone)
                // Up to the next minute: never sooner than the server says.
                .plus({ milliseconds: seconds * 1000 + 59_999 })
                .startOf('minute')
                .setLocale(locale.luxonCode)
                .toLocaleString(DateTime.TIME_SIMPLE),
        );
    };
}
