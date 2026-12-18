import * as React from 'react';

import { DateTime } from '@busypeople/lib/time/types';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** The time now in a zone, kept current: makes a wrong zone obvious. */
export function ZoneClock({
    className,
    zone,
}: {
    className?: string;
    zone: string;
}) {
    const { locale } = useI18N();
    const [now, setNow] = React.useState(() => DateTime.now());
    React.useEffect(() => {
        const timer = window.setInterval(() => setNow(DateTime.now()), 15000);
        return () => window.clearInterval(timer);
    }, []);
    return (
        <time
            className={cn('font-medium', 'tabular-nums', className)}
            data-slot="zone-clock"
        >
            {now
                .setZone(zone)
                .setLocale(locale?.luxonCode ?? 'en-US')
                .toLocaleString(DateTime.TIME_SIMPLE)}
        </time>
    );
}
