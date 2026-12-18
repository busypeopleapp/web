import * as React from 'react';

import { Badge } from '@busypeople/ui/components/badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * A pending member of a private chat: waiting for them to set up
 * encryption (they have no identity yet), or for a member's device to add
 * theirs.
 */
export function EncryptionPendingBadge({ user }: { user: string }) {
    const { __ } = useI18N();
    const { e2ee: api } = useAPI();
    const [hasIdentity, setHasIdentity] = React.useState<boolean | null>(null);

    React.useEffect(() => {
        let cancelled = false;
        api.e2eeUsersUserIdIdentityGet(user)
            .then(() => {
                if (!cancelled) setHasIdentity(true);
            })
            .catch(() => {
                if (!cancelled) setHasIdentity(false);
            });
        return () => {
            cancelled = true;
        };
    }, [api, user]);

    return hasIdentity === false ? (
        <Badge
            title={__(
                'They will be added once they set up end-to-end encryption.',
            )}
            variant="outline"
        >
            {__('Waiting for encryption setup')}
        </Badge>
    ) : (
        <Badge
            title={__(
                'Waiting for a member’s device to add them to the encrypted chat',
            )}
            variant="outline"
        >
            {__('Pending')}
        </Badge>
    );
}
