import { searchTimeZones, timeZoneOptions } from '@busypeople/lib/time/zones';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/time/zones', () => {
    it.concurrent('lists zones by offset, then name', ({ expect }) => {
        // In winter: Paris is UTC+1, New York UTC−5.
        const options = timeZoneOptions(
            DateTime.fromISO('2026-01-15T12:00', { zone: 'UTC' }),
        );
        const paris = options.find((o) => o.zone === 'Europe/Paris');
        expect(paris).toEqual({
            label: 'UTC+01:00 · Europe/Paris',
            offset: 60,
            zone: 'Europe/Paris',
        });
        const newYork = options.find((o) => o.zone === 'America/New_York');
        expect(newYork?.label).toBe('UTC-05:00 · America/New York');
        expect(options.some((o) => o.zone === 'UTC')).toBe(true);
        for (let i = 1; i < options.length; i++) {
            expect(options[i]!.offset).toBeGreaterThanOrEqual(
                options[i - 1]!.offset,
            );
        }
    });

    it.concurrent('follows daylight saving time', ({ expect }) => {
        const summer = timeZoneOptions(
            DateTime.fromISO('2026-07-15T12:00', { zone: 'UTC' }),
        );
        expect(summer.find((o) => o.zone === 'Europe/Paris')?.offset).toBe(120);
    });

    it.concurrent('finds zones by part of their name', ({ expect }) => {
        const options = timeZoneOptions(
            DateTime.fromISO('2026-01-15T12:00', { zone: 'UTC' }),
        );
        const zones = (query: string) =>
            searchTimeZones(options, query).map((o) => o.zone);
        expect(zones('Paris')).toEqual(['Europe/Paris']);
        expect(zones('  paris ')).toEqual(['Europe/Paris']);
        expect(zones('new york')).toEqual(['America/New_York']);
        expect(zones('sao')).toContain('America/Sao_Paulo');
        expect(zones('são')).toContain('America/Sao_Paulo');
        expect(zones('europe par')).toEqual(['Europe/Paris']);
        expect(zones('utc+01')).toContain('Europe/Paris');
        expect(zones('nowhere')).toEqual([]);
        expect(zones('')).toHaveLength(options.length);
    });
});
