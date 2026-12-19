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

    it.concurrent(
        "lists tzdata's zones without Intl.supportedValuesOf",
        ({ expect }) => {
            // As in React Native's Hermes. Synchronous: no other test sees it.
            const intl = Intl as { supportedValuesOf?: unknown };
            const own = intl.supportedValuesOf;
            let options: ReturnType<typeof timeZoneOptions>;
            try {
                delete intl.supportedValuesOf;
                expect(intl.supportedValuesOf).toBeUndefined();
                options = timeZoneOptions(
                    DateTime.fromISO('2026-01-15T12:00', { zone: 'UTC' }),
                );
            } finally {
                intl.supportedValuesOf = own;
            }
            const zones = options.map((o) => o.zone);
            expect(zones).toContain('UTC');
            expect(zones).toContain('Europe/Paris');
            expect(zones).toContain('America/New_York');
            expect(options.find((o) => o.zone === 'Europe/Paris')?.label).toBe(
                'UTC+01:00 · Europe/Paris',
            );
            expect(
                options.find((o) => o.zone === 'America/New_York')?.label,
            ).toBe('UTC-05:00 · America/New York');
            for (const o of options) {
                expect(o.label).toMatch(/^UTC[+-]\d{2}:\d{2} · \S/);
                expect(o.label).not.toContain('_');
            }
            for (let i = 1; i < options.length; i++) {
                const [a, b] = [options[i - 1]!, options[i]!];
                expect(
                    a.offset < b.offset ||
                        (a.offset === b.offset &&
                            a.zone.localeCompare(b.zone) <= 0),
                ).toBe(true);
            }
        },
    );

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
