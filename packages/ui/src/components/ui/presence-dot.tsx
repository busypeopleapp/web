import useI18N from '@busypeople/ui/hooks/i18n/use';
import usePresence from '@busypeople/ui/hooks/realtime/use-presence';
import { cn } from '@busypeople/ui/lib/utils';

interface IPresenceDotProps {
    className?: string;
    /** Whose presence. */
    user: string;
}

/**
 * Someone's presence as a dot: green when online, amber when away (chosen,
 * or idle on every device), red when they don't want to be disturbed,
 * nothing when offline or unknown (realtime disabled). Said to screen
 * readers and on hover.
 */
function PresenceDot({ className, user }: IPresenceDotProps) {
    const { __ } = useI18N();
    const presence = usePresence([user])[user];
    const status = presence?.status;
    if (!status || status === 'offline') return null;
    const label = {
        away: presence.auto ? __('Away (inactive)') : __('Away'),
        dnd: __('Do not disturb'),
        online: __('Online'),
    }[status];
    return (
        <span
            aria-label={label}
            className={cn(
                'border-2',
                'border-background',
                'rounded-full',
                'size-3',

                status === 'online' && 'bg-emerald-500',
                status === 'away' && 'bg-amber-500',
                status === 'dnd' && 'bg-red-500',
                className,
            )}
            data-auto={presence.auto ? '' : undefined}
            data-slot="presence-dot"
            data-status={status}
            role="img"
            title={label}
        />
    );
}

export { PresenceDot };
