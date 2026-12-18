import * as React from 'react';
import { Link } from 'react-router';

import { describeError } from '@busypeople/lib/error/describe';
import type {
    CalendarsStatsGetPeriodEnum as StatsPeriod,
    CalendarsStatsOutput as Stats,
} from '@busypeople/server/client/api';
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import type { DateTime } from 'luxon';

interface IPeriodStatsCardProps {
    /** What the busiest bucket is called: "Busiest day"… */
    busiestLabel: string;
    /**
     * The busiest bucket's name as its figure, short to fit ("Mon 23
     * Nov"); the full name then shows on hover. Defaults to `full`.
     */
    compact?: (i: number) => string;
    /** A bucket's name in full: "Monday", "27 November", "March". */
    full: (i: number) => string;
    /** A bucket's page (that day, that month), when a calendar opens it. */
    linkOf?: (i: number) => string;
    period: StatsPeriod;
    /** A bucket's label under its bar, or none. */
    short: (i: number) => string;
    /** The period's first day. */
    start: DateTime;
    title: string;
}

/**
 * A period of the user's calendars in figures: events, hours, the busiest
 * day or month (a link to it), and the hours of each as bars.
 */
export function PeriodStatsCard({
    busiestLabel,
    compact,
    full,
    linkOf,
    period,
    short,
    start,
    title,
}: IPeriodStatsCardProps) {
    const { __, __n } = useI18N();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    // The user's time zone, cutting the period into their days.
    const zone = useTimeZone();
    // Read again when an event of a calendar changes.
    const { versions } = useCalendars();
    const version = [...versions.values()].reduce((a, b) => a + b, 0);
    const [stats, setStats] = React.useState<null | Stats>(null);
    const [failed, setFailed] = React.useState(false);
    const workspaceId = workspace?.id;
    const day = start.toISODate()!;
    React.useEffect(() => {
        if (!workspaceId) return;
        let cancelled = false;
        api.calendarsStatsGet(workspaceId, period, day, zone)
            .then((res) => {
                if (cancelled) return;
                setStats(res.data);
                setFailed(false);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/calendar:stats',
                ).debug('could not read calendar stats', describeError(err));
                setFailed(true);
            });
        return () => {
            cancelled = true;
        };
    }, [
        api,
        day,
        getLogger,
        period,
        /* effect dep */ version,
        workspaceId,
        zone,
    ]);

    const most = Math.max(0, ...(stats?.buckets ?? []));
    // Nothing in the period: no figures, only a word.
    const empty = !stats?.events && !stats?.hours && most === 0;
    const busiest = most > 0 ? (stats?.buckets.indexOf(most) ?? -1) : -1;
    const figure = cn('font-semibold', 'text-2xl', 'whitespace-nowrap');
    const term = cn('text-muted-foreground', 'text-xs', 'truncate');

    return (
        <Card>
            <CardHeader>
                <CardTitle>{title}</CardTitle>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-6')}>
                {stats && empty ? (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('Not enough data to show yet. Come back later.')}
                    </p>
                ) : stats ? (
                    <>
                        {/* The busiest on a row of its own: a name, wider. */}
                        <dl className={cn('gap-4', 'grid', 'grid-cols-2')}>
                            <div>
                                <dt className={term}>{__('Events')}</dt>
                                <dd className={figure}>{stats.events}</dd>
                            </div>
                            <div>
                                <dt className={term}>{__('In events')}</dt>
                                <dd className={figure}>
                                    {__n(
                                        '%d hour',
                                        '%d hours',
                                        stats.hours,
                                        stats.hours,
                                    )}
                                </dd>
                            </div>
                            <div className={cn('col-span-2', 'min-w-0')}>
                                <dt className={term}>{busiestLabel}</dt>
                                <dd
                                    className={cn(
                                        'first-letter:uppercase',
                                        'font-semibold',
                                        'text-2xl',
                                        'truncate',
                                    )}
                                    title={
                                        busiest < 0 ? undefined : full(busiest)
                                    }
                                >
                                    {busiest < 0 ? (
                                        '—'
                                    ) : linkOf ? (
                                        <Link
                                            aria-label={full(busiest)}
                                            className={cn('hover:underline')}
                                            to={linkOf(busiest)}
                                        >
                                            {(compact ?? full)(busiest)}
                                        </Link>
                                    ) : (
                                        (compact ?? full)(busiest)
                                    )}
                                </dd>
                            </div>
                        </dl>
                        <ol
                            aria-label={__('Hours in events')}
                            className={cn(
                                'flex',
                                'gap-0.5',
                                'h-32',
                                'items-end',
                            )}
                        >
                            {stats.buckets.map((hours, i) => {
                                const label = __n(
                                    '%s: %d hour',
                                    '%s: %d hours',
                                    hours,
                                    full(i),
                                    hours,
                                );
                                return (
                                    <li
                                        aria-label={label}
                                        className={cn(
                                            'flex',
                                            'flex-1',
                                            'flex-col',
                                            'gap-1',
                                            'h-full',
                                            'items-center',
                                            'justify-end',
                                            'min-w-0',
                                        )}
                                        key={i}
                                        title={label}
                                    >
                                        <span
                                            className={cn(
                                                'bg-primary',
                                                'rounded-sm',
                                                'w-full',
                                            )}
                                            style={{
                                                height: `${most ? (hours / most) * 100 : 0}%`,
                                                minHeight: hours ? 2 : 0,
                                            }}
                                        />
                                        <span
                                            aria-hidden
                                            className={cn(
                                                'h-4',
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                        >
                                            {short(i)}
                                        </span>
                                    </li>
                                );
                            })}
                        </ol>
                    </>
                ) : failed ? (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('The figures could not be loaded.')}
                    </p>
                ) : (
                    <Skeleton className={cn('h-40', 'w-full')} />
                )}
            </CardContent>
        </Card>
    );
}
