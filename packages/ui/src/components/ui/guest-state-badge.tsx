import type { GuestsrestInvitationOutput } from '@busypeople/server/client/api';
import { Badge } from '@busypeople/ui/components/badge';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/** Where the invitation of someone from outside the workspace stands. */
function GuestStateBadge({ state }: Pick<GuestsrestInvitationOutput, 'state'>) {
    const { __p } = useI18N();
    return (
        <Badge variant={state === 'accepted' ? 'default' : 'outline'}>
            {state === 'accepted'
                ? __p('guest-state', 'Accepted')
                : state === 'expired'
                  ? __p('guest-state', 'Expired')
                  : state === 'revoked'
                    ? __p('guest-state', 'Revoked')
                    : __p('guest-state', 'Pending')}
        </Badge>
    );
}

export { GuestStateBadge };
