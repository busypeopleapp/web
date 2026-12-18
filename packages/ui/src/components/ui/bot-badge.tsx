import { Badge } from '@busypeople/ui/components/badge';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Bot } from 'lucide-react';

interface IBotBadgeProps {
    className?: string;
    /** Its integration was removed: "Removed bot". */
    removed?: boolean;
}

/**
 * Tells an integration's bot from a person, wherever its name shows: a bot
 * may share a member's name.
 */
function BotBadge({ className, removed }: IBotBadgeProps) {
    const { __p } = useI18N();
    return (
        <Badge
            className={cn(
                'align-middle',
                'gap-0.5',
                'leading-none',
                'px-1.5',
                'py-px',
                'text-[0.625rem]',

                className,
            )}
            data-slot="bot-badge"
            variant="secondary"
        >
            <Bot aria-hidden />
            {removed
                ? __p('member-kind', 'Removed bot')
                : __p('member-kind', 'Bot')}
        </Badge>
    );
}

export { BotBadge };
