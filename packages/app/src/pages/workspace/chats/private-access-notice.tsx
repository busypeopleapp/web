import { Link } from 'react-router';

import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Lock } from 'lucide-react';

/**
 * Why a direct chat or a group can't be started here: private chats are
 * off in the workspace, or encryption isn't set up on this browser (with
 * the way there; `onNavigate` closes what shows it, a dialog).
 */
export function PrivateAccessNotice({
    onNavigate,
    reason,
}: {
    onNavigate?: () => void;
    reason: 'disabled' | 'setup';
}) {
    const { __ } = useI18N();
    return (
        <Alert>
            <Lock />
            <AlertDescription>
                {reason === 'disabled' ? (
                    __(
                        'Direct messages and groups are end-to-end encrypted, and this workspace turned them off.',
                    )
                ) : (
                    <span>
                        {__(
                            'Direct messages and groups are end-to-end encrypted. Set up encryption on this device first.',
                        )}{' '}
                        <Link
                            className={cn('underline')}
                            to="/preferences/encryption"
                            onClick={onNavigate}
                        >
                            {__('Encryption settings')}
                        </Link>
                    </span>
                )}
            </AlertDescription>
        </Alert>
    );
}
