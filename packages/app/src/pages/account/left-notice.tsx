import { useSearchParams } from 'react-router';

import { LEFT_PARAM } from '@busypeople/app/pages/account/left';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Info } from 'lucide-react';

/**
 * Says, once arrived from a workspace the user can no longer use, why
 * they are here: nothing otherwise.
 */
export function LeftNotice({ className }: { className?: string }) {
    const { __ } = useI18N();
    const [params] = useSearchParams();
    const reason = params.get(LEFT_PARAM);
    if (reason !== 'erased' && reason !== 'gone') return null;
    return (
        <Alert
            className={cn('max-w-xl', 'w-full', className)}
            data-slot="left-notice"
        >
            <Info />
            {reason === 'erased' ? (
                <>
                    <AlertTitle>
                        {__('Your data is being deleted from that workspace')}
                    </AlertTitle>
                    <AlertDescription>
                        {__(
                            'You are no longer a member of it. Your account and your other workspaces are not affected, and your exports stay in My exports.',
                        )}
                    </AlertDescription>
                </>
            ) : (
                <>
                    <AlertTitle>
                        {__('Workspace no longer available')}
                    </AlertTitle>
                    <AlertDescription>
                        {__(
                            'You can no longer use that workspace. If you think this is a mistake, ask its administrator.',
                        )}
                    </AlertDescription>
                </>
            )}
        </Alert>
    );
}
