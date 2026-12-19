import {
    connectionIdOf,
    providerName,
    signInMethodName,
} from '@busypeople/lib/auth/sign-in';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import type { SignOutReason } from '@busypeople/ui/hooks/auth/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** An identity provider of the workspace, to name. */
interface IConnection {
    id: string;
    name: string;
}

interface ISignOutNoticeProps {
    className?: string;
    /** The workspace's identity providers, to name a revoked one. */
    connections?: readonly IConnection[];
    /** The method the workspace no longer allows (`signOutMethod`). */
    method?: string;
    /** Why the server ended the last session (`signOutReason`). */
    reason?: SignOutReason;
}

/**
 * Why the server ended the last session, on a sign-in page: nothing when
 * it has nothing to say.
 */
function SignOutNotice({
    className,
    connections = [],
    method,
    reason,
}: ISignOutNoticeProps) {
    const { __ } = useI18N();
    const message = messageOf(reason, method, connections);
    if (!message) return null;
    return (
        <Alert
            className={cn(className)}
            data-slot="sign-out-notice"
            variant="destructive"
        >
            <AlertDescription>{message}</AlertDescription>
        </Alert>
    );

    function messageOf(
        why: SignOutReason | undefined,
        revoked: string | undefined,
        list: readonly IConnection[],
    ): null | string {
        switch (why) {
            case 'email_domain_not_allowed':
                return __(
                    'Your email address is not in a domain this workspace allows.',
                );
            case 'mfa_required':
                return __('Sign in again with your second factor to continue.');
            case 'sign_in_method_revoked': {
                if (revoked === 'password') {
                    return __(
                        'This workspace no longer allows signing in with a password: sign in another way.',
                    );
                }
                // Ended by the workspace's identity provider: its name,
                // when still listed.
                if (connectionIdOf(revoked)) {
                    const name = signInMethodName(revoked ?? '', list);
                    return name
                        ? __('%s no longer lets you in. Sign in again.', name)
                        : __(
                              'The workspace’s identity provider no longer lets you in. Sign in again.',
                          );
                }
                return revoked
                    ? __(
                          'This workspace no longer allows signing in with %s: sign in another way.',
                          providerName(revoked),
                      )
                    : __(
                          'This workspace no longer allows the way you signed in: sign in another way.',
                      );
            }
            // The session ended: signed out from elsewhere, by an admin,
            // with a password change, or the account was deactivated.
            case 'ended_elsewhere':
                return __('You were signed out from another device.');
            case 'password_changed':
            case 'password_reset':
                return __(
                    'Your password was changed. Sign in with the new one.',
                );
            case 'ended_by_admin':
                return __('An administrator signed you out.');
            case 'account_deactivated':
                return __(
                    'Your account was deactivated. Contact your administrator.',
                );
            case 'expired':
                return __('Your session expired.');
            default:
                return null;
        }
    }
}

export { SignOutNotice };
