import {
    newEventHref,
    readNewEvent,
} from '@busypeople/lib/calendars/new-event';

import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

describe('new event links', () => {
    const start = DateTime.fromISO('2026-12-02T14:30:00Z', { zone: 'utc' });
    const end = start.plus({ minutes: 30 });

    it('carries the times and the guests', () => {
        const href = newEventHref(start, end, ['u1', 'u2']);
        expect(href.startsWith('/calendar/new?')).toBe(true);
        const read = readNewEvent(new URL(href, 'https://x').searchParams);
        expect(read?.start.toMillis()).toBe(start.toMillis());
        expect(read?.end.toMillis()).toBe(end.toMillis());
        expect(read?.guests).toEqual(['u1', 'u2']);
    });

    it('reads no guest, and each one once', () => {
        expect(
            readNewEvent(
                new URLSearchParams(newEventHref(start, end).split('?')[1]),
            )?.guests,
        ).toEqual([]);
        const twice = new URLSearchParams(
            newEventHref(start, end, ['u1', 'u1']).split('?')[1],
        );
        expect(readNewEvent(twice)?.guests).toEqual(['u1']);
    });

    it('refuses wrong times', () => {
        expect(readNewEvent(new URLSearchParams(''))).toBeNull();
        expect(readNewEvent(new URLSearchParams('new=nope/nope'))).toBeNull();
        // The end before the start.
        expect(
            readNewEvent(
                new URLSearchParams(`new=${end.toISO()}/${start.toISO()}`),
            ),
        ).toBeNull();
    });
});
