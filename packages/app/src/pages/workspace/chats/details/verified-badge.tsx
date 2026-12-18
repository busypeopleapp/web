import { Badge } from '@busypeople/ui/components/badge';
import useSafetyCode from '@busypeople/ui/hooks/e2ee/use-safety-code';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * Whether the user verified someone of a private chat: "Verified", or
 * "Identity changed" once they made a new identity; nothing otherwise.
 */
export function VerifiedBadge({ user }: { user: string }) {
    const { __ } = useI18N();
    const { lapsed, verified } = useSafetyCode(user);
    if (lapsed) {
        return (
            <Badge
                title={__(
                    'They made a new identity since you verified them. Compare the numbers again.',
                )}
                variant="destructive"
            >
                {__('Identity changed')}
            </Badge>
        );
    }
    return verified ? (
        <Badge variant="secondary">{__('Verified')}</Badge>
    ) : null;
}
