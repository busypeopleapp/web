import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Store } from 'lucide-react';

/** Marks a plan or workspace the SaaS selling the instance manages. */
export function ManagedBadge({ className }: { className?: string }) {
    const { __ } = useI18N();
    return (
        <Badge
            className={cn('shrink-0', className)}
            data-slot="managed-badge"
            variant="outline"
        >
            {__('Managed by the SaaS')}
        </Badge>
    );
}

/**
 * Why a managed plan or workspace can't be changed here: the SaaS selling
 * the instance manages it.
 */
export function ManagedNotice({ kind }: { kind: 'plan' | 'workspace' }) {
    const { __ } = useI18N();
    return (
        <Alert data-slot="managed-notice">
            <Store className={cn('size-4')} />
            <AlertDescription>
                {kind === 'plan'
                    ? __(
                          'The SaaS that sells this instance manages this plan: change it there.',
                      )
                    : __(
                          'The SaaS that sells this instance manages this workspace: change it there.',
                      )}
            </AlertDescription>
        </Alert>
    );
}
