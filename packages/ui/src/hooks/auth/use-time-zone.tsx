import useAuth from '@busypeople/ui/hooks/auth/use';
import { effectiveZone } from '@busypeople/ui/lib/time-zone';

/**
 * The time zone dates are shown in: the user's preference, or the device's.
 * Components that build dates in it re-render when it changes.
 */
export default function useTimeZone(): string {
    const { user } = useAuth();
    return effectiveZone(user?.time_zone);
}
