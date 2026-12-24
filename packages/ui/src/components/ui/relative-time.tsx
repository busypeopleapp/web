import * as React from 'react';

import { capitalize } from '@busypeople/lib/strings/utils';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRelativeTime from '@busypeople/ui/hooks/i18n/use-relative-time';
import { cn } from '@busypeople/ui/lib/utils';

import { DateTime } from 'luxon';

/** Stands for the moment in its sentence, to find where it's said. */
const MARK = '\u0000';

interface IRelativeTimeProps extends Omit<
    React.ComponentProps<'time'>,
    'children' | 'dateTime'
> {
    /** The moment said (an ISO date when it's a string). */
    at: DateTime | string;
    /** A day rather than a moment (a due date): no time on hover. */
    dateOnly?: boolean;
    /**
     * Reached by keyboard, for its tooltip. Off inside a button or a link.
     *
     * @defaultValue true
     */
    focusable?: boolean;
    /**
     * The sentence it's said in, translated: `(ago) => __('Edited %s', ago)`.
     * Only the words of the moment have the exact date on hover, as the
     * sentence may say another one. None: the moment alone.
     */
    sentence?: (ago: string) => string;
    /** What's shown on hover, around the exact date; none: it alone. */
    tooltip?: (exact: string) => React.ReactNode;
}

/**
 * How long ago (or until) a moment, said live ("a minute ago"), with its
 * exact date on hover, in the user's language and time zone: "Thursday,
 * December 24, 2026 8:22:06 AM". Nothing for a date that can't be read.
 */
function RelativeTime({
    at,
    className,
    dateOnly,
    focusable = true,
    sentence,
    tooltip,
    ...props
}: IRelativeTimeProps) {
    const { locale } = useI18N();
    const zone = useTimeZone();
    const relative = useRelativeTime();
    const when = (typeof at === 'string' ? DateTime.fromISO(at) : at)
        .setZone(zone)
        .setLocale(locale?.luxonCode ?? 'en-US');
    if (!when.isValid) return null;
    // The sentence's text on each side of the moment.
    const [before, after] = sentence ? sentence(MARK).split(MARK) : [];
    const day = capitalize(when.toLocaleString(DateTime.DATE_HUGE));
    const exact = dateOnly
        ? day
        : `${day} ${when.toLocaleString(DateTime.TIME_WITH_SECONDS)}`;

    return (
        <>
            {before}
            <TooltipProvider delayDuration={200}>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <time
                            className={cn(className)}
                            data-slot="relative-time"
                            dateTime={
                                (dateOnly ? when.toISODate() : when.toISO()) ??
                                undefined
                            }
                            tabIndex={focusable ? 0 : undefined}
                            {...props}
                        >
                            {relative(when)}
                        </time>
                    </TooltipTrigger>
                    <TooltipContent>
                        {tooltip ? tooltip(exact) : exact}
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>
            {after}
        </>
    );
}

export { type IRelativeTimeProps, RelativeTime };
