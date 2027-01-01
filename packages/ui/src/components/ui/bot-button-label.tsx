import * as React from 'react';

import type { IActionIcon } from '@busypeople/lib/chats/actions';
import { Icon } from '@busypeople/ui/components/icon';
import { isLucideIcon } from '@busypeople/ui/lib/lucide-icons';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, ExternalLink } from 'lucide-react';

const SIGNS = { external: ExternalLink, used: Check };

/** Keeps the room of an icon while it loads. */
function Room(props: React.SVGProps<SVGSVGElement>) {
    return <svg {...props} />;
}

interface IBotButtonLabelProps {
    /** Out of sight, but still read and keeping its room. */
    hidden?: boolean;
    /** The bot's; one our version of Lucide lacks leaves no trace. */
    icon?: IActionIcon;
    /**
     * Ours. `used` takes the place of the bot's icon, `external` goes on its
     * other side; on the left when there is none.
     */
    sign?: keyof typeof SIGNS;
}

/**
 * What a button of a bot shows: its label, the bot's icon and our sign.
 * They go straight into the button, which sizes the icons it contains.
 */
function BotButtonLabel({
    children,
    hidden = false,
    icon,
    sign,
}: React.PropsWithChildren<IBotButtonLabelProps>) {
    const look = cn(hidden && 'opacity-0');
    const known = icon && isLucideIcon(icon.name) ? icon : undefined;
    const side = known?.position;

    const own = known && sign !== 'used' && (
        <Icon
            aria-hidden
            className={look}
            default={Room}
            key={known.name}
            lucide={known.name}
        />
    );
    // The bot may have chosen the very same sign: once is enough.
    const Sign =
        sign && !(sign === 'external' && known?.name === 'external-link')
            ? SIGNS[sign]
            : null;
    const signOnRight = sign === 'used' ? side === 'right' : side === 'left';
    const ours = Sign && <Sign aria-hidden className={look} />;

    return (
        <>
            {side === 'left' && own}
            {!signOnRight && ours}
            <span className={cn('min-w-0', look)}>{children}</span>
            {signOnRight && ours}
            {side === 'right' && own}
        </>
    );
}

export { BotButtonLabel, type IBotButtonLabelProps };
