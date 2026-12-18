import { relativeTime } from '@busypeople/lib/time/relative';

import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

const NOW = Date.parse('2026-11-30T12:00:00Z');
const words = {
    aMinuteAgo: 'a minute ago',
    fewSecondsAgo: 'a few seconds ago',
    inAMinute: 'in a minute',
    inFewSeconds: 'in a few seconds',
    justNow: 'just now',
};
const ago = (seconds: number) =>
    relativeTime(new Date(NOW - seconds * 1000).toISOString(), {
        locale: 'en-US',
        now: NOW,
        words,
    });

describe('relativeTime', () => {
    it('says just now, never 0 seconds', () => {
        expect(ago(0)).toBe('just now');
        expect(ago(9)).toBe('just now');
        expect(ago(-5)).toBe('just now');
    });

    it('says a few seconds, then a minute', () => {
        expect(ago(20)).toBe('a few seconds ago');
        expect(ago(60)).toBe('a minute ago');
        expect(ago(-20)).toBe('in a few seconds');
        expect(ago(-60)).toBe('in a minute');
    });

    it('then counts in the language', () => {
        expect(ago(13 * 60)).toBe('13 minutes ago');
        expect(ago(-2 * 3600)).toBe('in 2 hours');
        expect(
            relativeTime(DateTime.fromMillis(NOW - 3 * 86_400_000), {
                locale: 'fr-FR',
                now: NOW,
                words,
            }),
        ).toBe('il y a 3 jours');
    });

    it('is empty for a date it cannot read', () => {
        expect(
            relativeTime('not a date', { locale: 'en-US', now: NOW, words }),
        ).toBe('');
    });
});
