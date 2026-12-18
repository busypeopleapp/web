import type { WorkspacesWorkspaceMemberOutputAccountEnum } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { CopyField } from '@busypeople/ui/components/copy-field';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Ban, Link2, MailQuestion, Shield } from 'lucide-react';

/**
 * The state of a member's BusyPeople account, when it isn't the usual one:
 * invited but never signed in, or disabled by an instance admin.
 */
export function AccountBadge({
    account,
}: {
    account: WorkspacesWorkspaceMemberOutputAccountEnum;
}) {
    const { __ } = useI18N();
    if (account === 'pending') {
        return (
            <Badge data-slot="member-pending" variant="outline">
                <MailQuestion className={cn('size-3')} />
                {__('Invitation pending')}
            </Badge>
        );
    }
    if (account === 'disabled') {
        return (
            <Badge data-slot="member-disabled" variant="destructive">
                <Ban className={cn('size-3')} />
                {__('Account disabled, can’t sign in')}
            </Badge>
        );
    }
    return null;
}

/** A workspace admin. */
export function AdminBadge() {
    const { __ } = useI18N();
    return (
        <Badge data-slot="member-admin" variant="secondary">
            <Shield className={cn('size-3')} />
            {__('Admin')}
        </Badge>
    );
}

/**
 * The link a new member opens to choose their password, when this
 * BusyPeople instance doesn't send emails: for the admin to pass on.
 */
export function ActivationLink({ link }: { link: string }) {
    const { __ } = useI18N();
    return (
        <Alert data-slot="member-activation-link">
            <Link2 />
            <AlertDescription className={cn('flex', 'flex-col', 'gap-2')}>
                <span>
                    {__(
                        'This BusyPeople instance doesn’t send emails: give this link to the person so they can choose their password.',
                    )}
                </span>
                <CopyField label={__('Invitation link')} value={link} />
            </AlertDescription>
        </Alert>
    );
}
