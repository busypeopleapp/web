import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CircleCheck } from 'lucide-react';

/** The tick of a status that completes the tasks reaching it. */
export function CompletingStatusIcon({
    'data-slot': slot = 'status-completes',
}: {
    'data-slot'?: string;
}) {
    const { __ } = useI18N();
    const label = __('Tasks moved here are completed');
    return (
        <CircleCheck
            aria-label={label}
            className={cn('shrink-0', 'size-3.5', 'text-muted-foreground')}
            data-slot={slot}
            role="img"
        >
            <title>{label}</title>
        </CircleCheck>
    );
}
