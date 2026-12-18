import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Eye } from 'lucide-react';

/**
 * Atop every page of a read-only workspace: members may read and export,
 * not change anything. Says nothing of why (an admin's choice, an ended
 * subscription…).
 */
export const ReadOnlyBanner = () => {
    const { __ } = useI18N();
    const { readOnly } = useWorkspaceState();
    if (!readOnly) return null;
    return (
        <div
            className={cn(
                'bg-amber-50',
                'border-amber-200',
                'border-b',
                'dark:bg-amber-950/40',
                'dark:border-amber-900',
                'dark:text-amber-100',
                'flex',
                'gap-2',
                'items-center',
                'px-4',
                'py-2',
                'text-amber-900',
                'text-sm',
            )}
            data-slot="read-only-banner"
            role="status"
        >
            <Eye aria-hidden className={cn('shrink-0', 'size-4')} />
            <span>
                <span className={cn('font-medium')}>
                    {__('This workspace is read-only.')}
                </span>{' '}
                {__('You can read and export its content, but not change it.')}
            </span>
        </div>
    );
};
