import * as React from 'react';

import { newEventHref } from '@busypeople/lib/calendars/new-event';
import {
    dayOf,
    lengthParts,
    SLOT_MAX,
    SLOT_STEP,
    slotLength,
    zoneGap,
    zonePlace,
} from '@busypeople/lib/time/availability';
import { DateTime } from '@busypeople/lib/time/types';
import { Button } from '@busypeople/ui/components/button';
import { Input } from '@busypeople/ui/components/input';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CalendarClock, CalendarPlus, Clock } from 'lucide-react';

/** How often the times shown move on. */
const TICK_MS = 30_000;

/** Now, moving on every TICK_MS while shown. */
function useNow(): DateTime {
    const [now, setNow] = React.useState(() => DateTime.now());
    React.useEffect(() => {
        const timer = setInterval(() => setNow(DateTime.now()), TICK_MS);
        return () => clearInterval(timer);
    }, []);
    return now;
}

/** A length named: "30 min", "1 hr", "1 hr 30 min". */
function useLengthName(): (minutes: number) => string {
    const { __ } = useI18N();
    return (total) => {
        const { hours, minutes } = lengthParts(total);
        if (!hours) return __('%d min', minutes);
        if (!minutes) return __('%d hr', hours);
        return __('%d hr %d min', hours, minutes);
    };
}

/**
 * A member's time now, and how it compares with the user's: the same time
 * zone, or their time with how far ahead or behind they are. Nothing when
 * their time zone is unknown.
 */
export function MemberLocalTime({ zone }: { zone: null | string }) {
    const { __, locale } = useI18N();
    const mine = useTimeZone();
    const now = useNow();
    const lengthName = useLengthName();
    if (!zone) return null;
    const gap = zoneGap(zone, mine, now);
    if (gap === null) return null;
    const time = now
        .setZone(zone)
        .setLocale(locale.luxonCode)
        .toLocaleString(DateTime.TIME_SIMPLE);
    return (
        <div
            className={cn(
                'flex',
                'gap-1.5',
                'items-center',
                'text-muted-foreground',
                'text-xs',
            )}
            data-slot="member-local-time"
            title={zone}
        >
            <Clock aria-hidden className={cn('shrink-0', 'size-3.5')} />
            {gap === 0 ? (
                __('Same time zone as you')
            ) : (
                <span>
                    {__('%s for them (%s)', time, zonePlace(zone))}
                    {' · '}
                    {gap > 0
                        ? __('%s ahead of you', lengthName(gap))
                        : __('%s behind you', lengthName(-gap))}
                </span>
            )}
        </div>
    );
}

/**
 * The next slot free for both the user and another member (no event for
 * either, free ones and unanswered or "maybe" invitations included; only
 * declined invitations and cancelled events don't count), within the
 * workspace's working hours, in the user's time, with its length to pick (the workspace's
 * default, 1 hr, 2 hr or typed) and a new event there with them as guest.
 * Nothing while calendars are off.
 */
export function MemberFreeSlot({
    user,
    workspaceId,
}: {
    user: string;
    workspaceId: string;
}) {
    const { __, __p, locale } = useI18N();
    const { calendars: api } = useAPI();
    const { calendars: settings } = useWorkspaceSettings();
    const { linkComponent: Link } = useReferences();
    const zone = useTimeZone();
    const lengthName = useLengthName();
    const [length, setLength] = React.useState(settings.freeSlotMinutes);
    // A calendar changed (an event made, an invitation answered, live):
    // searched again.
    const { versions } = useCalendars();
    const calendarsVersion = [...versions.values()].reduce((x, y) => x + y, 0);
    // A length being typed, in hours and minutes; null: not typing.
    const [typing, setTyping] = React.useState<null | {
        hours: string;
        minutes: string;
    }>(null);

    const { data, error } = useAPIQuery(
        () =>
            settings.enabled
                ? api.calendarsMembersUserNextFreeGet(workspaceId, user, length)
                : Promise.resolve({ data: null }),
        [
            api,
            length,
            settings.enabled,
            user,
            /* effect dep */ calendarsVersion,
            workspaceId,
        ],
        '@busypeople/ui/components/ui/member-availability',
    );
    if (!settings.enabled || error) return null;

    const choices = [
        ...new Set([settings.freeSlotMinutes, 60, 120].sort((a, b) => a - b)),
    ];
    const custom = !choices.includes(length);
    const commit = () => {
        const typed =
            typing === null
                ? null
                : slotLength(
                      String(
                          Number(typing.hours || 0) * 60 +
                              Number(typing.minutes || 0),
                      ),
                  );
        if (typed !== null) setLength(typed);
        setTyping(null);
    };

    const keys = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') {
            e.stopPropagation();
            setTyping(null);
        }
    };

    const start = data?.start ? DateTime.fromISO(data.start) : null;
    const end = data?.end ? DateTime.fromISO(data.end) : null;
    const lang = locale.luxonCode;
    const slot = (() => {
        if (!start || !end) return null;
        const from = start.setZone(zone).setLocale(lang);
        const range = `${from.toLocaleString(DateTime.TIME_SIMPLE)} – ${end
            .setZone(zone)
            .setLocale(lang)
            .toLocaleString(DateTime.TIME_SIMPLE)}`;
        switch (dayOf(start, zone)) {
            case 'today':
                return __('Today, %s', range);
            case 'tomorrow':
                return __('Tomorrow, %s', range);
            default:
                return `${from.toLocaleString({
                    day: 'numeric',
                    month: 'short',
                    weekday: 'short',
                })}, ${range}`;
        }
    })();
    const href = start && end ? newEventHref(start, end, [user]) : null;
    const schedule = (
        <>
            <CalendarPlus aria-hidden />
            {__('Schedule')}
        </>
    );

    return (
        <div
            className={cn('border-t', 'flex', 'flex-col', 'gap-1.5', 'pt-2')}
            data-slot="member-free-slot"
        >
            <div
                className={cn(
                    'flex',
                    'gap-1.5',
                    'items-center',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                <CalendarClock
                    aria-hidden
                    className={cn('shrink-0', 'size-3.5')}
                />
                {__('Next free slot for you both')}
            </div>
            <div
                aria-label={__('Slot length')}
                className={cn('flex', 'flex-wrap', 'gap-1')}
                role="group"
            >
                {choices.map((minutes) => (
                    <Button
                        aria-pressed={length === minutes}
                        className={cn('h-6', 'px-2', 'text-xs')}
                        key={minutes}
                        size="sm"
                        type="button"
                        variant={length === minutes ? 'secondary' : 'ghost'}
                        onClick={() => {
                            setTyping(null);
                            setLength(minutes);
                        }}
                    >
                        {lengthName(minutes)}
                    </Button>
                ))}
                {typing === null ? (
                    <Button
                        aria-pressed={custom}
                        className={cn('h-6', 'px-2', 'text-xs')}
                        size="sm"
                        type="button"
                        variant={custom ? 'secondary' : 'ghost'}
                        onClick={() => {
                            const parts = lengthParts(length);
                            setTyping({
                                hours: String(parts.hours),
                                minutes: String(parts.minutes),
                            });
                        }}
                    >
                        {custom ? lengthName(length) : __('Custom…')}
                    </Button>
                ) : (
                    // Hours and minutes, applied on Enter or once the
                    // focus leaves both.
                    <span
                        aria-label={__('Custom length')}
                        className={cn(
                            'flex',
                            'gap-1',
                            'items-center',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                        role="group"
                        onBlur={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget)) {
                                commit();
                            }
                        }}
                    >
                        <Input
                            aria-label={__('Hours')}
                            autoFocus
                            className={cn('h-6', 'px-2', 'text-xs', 'w-14')}
                            max={SLOT_MAX / 60}
                            min={0}
                            step={String(1)}
                            type="number"
                            value={typing.hours}
                            onChange={(e) =>
                                setTyping({
                                    ...typing,
                                    hours: e.target.value,
                                })
                            }
                            onKeyDown={keys}
                        />
                        {__p('length-unit', 'hr')}
                        <Input
                            aria-label={__('Minutes')}
                            className={cn('h-6', 'px-2', 'text-xs', 'w-14')}
                            max={55}
                            min={0}
                            step={String(SLOT_STEP)}
                            type="number"
                            value={typing.minutes}
                            onChange={(e) =>
                                setTyping({
                                    ...typing,
                                    minutes: e.target.value,
                                })
                            }
                            onKeyDown={keys}
                        />
                        {__p('length-unit', 'min')}
                    </span>
                )}
            </div>
            {!data ? (
                <Skeleton className={cn('h-5', 'w-40')} />
            ) : (
                <div
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-2',
                        'items-center',
                        'justify-between',
                    )}
                >
                    <span
                        className={cn(
                            'text-sm',
                            slot && 'whitespace-nowrap',
                            !slot && 'text-muted-foreground',
                        )}
                        data-slot="member-free-slot-time"
                    >
                        {slot ??
                            __('No slot free for you both in the next 30 days')}
                    </span>
                    {href && (
                        <Button
                            asChild
                            className={cn('h-7', 'shrink-0')}
                            size="sm"
                            variant="outline"
                        >
                            {Link ? (
                                <Link href={href}>{schedule}</Link>
                            ) : (
                                <a href={href}>{schedule}</a>
                            )}
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}
