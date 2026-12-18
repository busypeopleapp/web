import InvalidLink from '@busypeople/app/pages/guest/invalid-link';
import { GuestMessage } from '@busypeople/app/pages/guest/message';
import type { GuestFailure } from '@busypeople/lib/guests/client';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/** Why a guest's link shows nothing, and what they can do about it. */
export function GuestFailureMessage({
    failure,
    onRetry,
    title,
}: {
    failure: GuestFailure;
    /** Loads again, when it may work. */
    onRetry: () => void;
    /** What could not be loaded, when it may work again. */
    title: string;
}) {
    const { __ } = useI18N();
    switch (failure) {
        case 'call_ended':
            return (
                <GuestMessage
                    text={__(
                        'If you expected it to go on, contact the person who invited you.',
                    )}
                    title={__('This call has ended')}
                />
            );
        case 'expired':
            return (
                <GuestMessage
                    text={__('Ask the person who invited you for a new one.')}
                    title={__('This invitation has expired')}
                />
            );
        case 'invalid_link':
            return <InvalidLink />;
        case 'off':
            return (
                <GuestMessage
                    text={__(
                        'This workspace doesn’t let guests in for now. Contact the person who invited you.',
                    )}
                    title={__('Invitation unavailable')}
                />
            );
        case 'revoked':
            return (
                <GuestMessage
                    text={__('Contact the person who invited you.')}
                    title={__('This invitation was withdrawn')}
                />
            );
        case 'unavailable':
            return (
                <GuestMessage
                    text={__(
                        'This invitation can’t be opened for now. Contact the person who invited you.',
                    )}
                    title={__('Invitation unavailable')}
                />
            );
        default:
            return (
                <GuestMessage
                    action={
                        <Button type="button" onClick={onRetry}>
                            {__('Try again')}
                        </Button>
                    }
                    text={
                        failure === 'too_many'
                            ? __(
                                  'Too many attempts. Wait a moment, then try again.',
                              )
                            : __('Check your connection, then try again.')
                    }
                    title={title}
                />
            );
    }
}
