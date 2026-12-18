import * as React from 'react';

import { InvitationsList } from '@busypeople/app/pages/workspace/calendar/invitations-card';
import { NextEventsList } from '@busypeople/app/pages/workspace/calendar/next-events-list';
import {
    type IUpcoming,
    useUpcoming,
} from '@busypeople/app/pages/workspace/calendar/use-upcoming';
import type { CalendarsCalendarOutput as Calendar } from '@busypeople/server/client/api';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** The side column shows from Tailwind's `xl` on (80rem). */
const WIDE = '(min-width: 80rem)';

/** Whether the window is wide enough for the side column. */
function useWide(): boolean {
    const [wide, setWide] = React.useState(
        () => window.matchMedia(WIDE).matches,
    );
    React.useEffect(() => {
        const query = window.matchMedia(WIDE);
        const onChange = () => setWide(query.matches);
        query.addEventListener('change', onChange);
        return () => query.removeEventListener('change', onChange);
    }, []);
    return wide;
}

/**
 * Under the month in the side column: the invitations waiting for an
 * answer in these calendars, then their next events. Read only while the
 * column shows.
 */
export function UpcomingAside({
    calendars,
    onOpen,
}: {
    calendars: Calendar[];
    /** An event clicked: its popover, next to it. */
    onOpen?: (upcoming: IUpcoming, anchor: HTMLElement) => void;
}) {
    const wide = useWide();
    if (!wide || calendars.length === 0) return null;
    return <Upcoming calendars={calendars} onOpen={onOpen} />;
}

function Upcoming({
    calendars,
    onOpen,
}: {
    calendars: Calendar[];
    onOpen?: (upcoming: IUpcoming, anchor: HTMLElement) => void;
}) {
    const { __ } = useI18N();
    const { loading, next, pending, refresh, titleOf } = useUpcoming(calendars);
    const heading = cn('font-semibold', 'mb-2', 'px-2', 'text-sm');

    return (
        <div className={cn('flex', 'flex-col', 'gap-6')}>
            {pending.length > 0 && (
                <section aria-label={__('Invitations')}>
                    <h3 className={heading}>{__('Invitations')}</h3>
                    <div className={cn('px-2')}>
                        <InvitationsList
                            compact
                            invitations={pending}
                            onAnswered={refresh}
                        />
                    </div>
                </section>
            )}
            <section aria-label={__('Next events')}>
                <h3 className={heading}>{__('Next events')}</h3>
                {loading && !next.length ? (
                    <Skeleton className={cn('h-24', 'w-full')} />
                ) : next.length ? (
                    <NextEventsList
                        next={next}
                        titleOf={titleOf}
                        onOpen={onOpen}
                    />
                ) : (
                    <p
                        className={cn(
                            'px-2',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {__('Nothing in the next 30 days.')}
                    </p>
                )}
            </section>
        </div>
    );
}
