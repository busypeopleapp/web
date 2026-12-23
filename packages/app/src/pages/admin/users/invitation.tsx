import { useState } from 'react';

import { ActivationLink } from '@busypeople/app/pages/workspace/members/account';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceErrorDetail,
    isConflictError,
    isRateLimitError,
} from '@busypeople/lib/error/service.error';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Mail } from 'lucide-react';

/** An invitation made: emailed, or a link to give when emails are off. */
export interface IUserInvitation {
    /** None: the instance emailed it. */
    link?: string;
    /** The workspace it is for. */
    workspaceId?: string;
}

/**
 * The invitation of a user who has no password yet: the one just made,
 * emailed or as a link to pass on, else a button to make it again.
 */
export function UserInvitation({
    created,
    email,
    onAccepted,
    userId,
    workspace,
}: {
    /** The invitation made with the user, when they were just created. */
    created?: IUserInvitation;
    email: string;
    /** They chose a password meanwhile: the user is to be read again. */
    onAccepted: () => void;
    userId: string;
    /** The workspace they are invited to. */
    workspace: { id: string; name: string };
}) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { getLogger } = useLogger();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<null | string>(null);
    const [made, setMade] = useState<IUserInvitation | undefined>(created);

    const resend = async () => {
        const logger = getLogger(
            '@busypeople/app/pages/admin/users/invitation:resend',
        );
        setBusy(true);
        setError(null);
        try {
            const res = await api.workspacesAdminIdMembersUserIdInvitationPost(
                workspace.id,
                userId,
            );
            logger.info('invitation made again', {
                userId,
                workspaceId: workspace.id,
            });
            setMade({ link: res.data.activation_link });
        } catch (err) {
            logger.debug('failed to resend an invitation', {
                userId,
                workspaceId: workspace.id,
                ...describeError(err),
            });
            if (isConflictError(err)) {
                onAccepted();
                return;
            }
            setError(
                isRateLimitError(err)
                    ? (getServiceErrorDetail(err) ??
                          __('An invitation can be resent once an hour.'))
                    : __('The invitation could not be sent.'),
            );
        } finally {
            setBusy(false);
        }
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-3')}
            data-slot="user-invitation"
        >
            {made?.link && <ActivationLink link={made.link} />}
            {made && !made.link && (
                <p className={cn('text-sm')} role="status">
                    {__('Invitation sent to %s.', email)}
                </p>
            )}
            {!made && (
                <Button
                    className={cn('w-fit')}
                    disabled={busy}
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => void resend()}
                >
                    <Mail className={cn('size-4')} />
                    {__('Resend invitation')}
                </Button>
            )}
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
        </div>
    );
}
