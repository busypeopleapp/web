import { dateMentionAttributes } from '@busypeople/lib/documents/dates';

import { describe, expect, it } from 'vitest';

describe('date mentions', () => {
    it('keeps a zone with a time only, and remind when set', () => {
        expect(
            dateMentionAttributes({
                date: '2026-12-01',
                time: '09:30',
                zone: 'Europe/Paris',
            }),
        ).toEqual({
            date: '2026-12-01',
            remind: null,
            time: '09:30',
            zone: 'Europe/Paris',
        });
        expect(
            dateMentionAttributes({
                date: '2026-12-01',
                remind: true,
                time: '25:00',
                zone: 'Europe/Paris',
            }),
        ).toEqual({ date: '2026-12-01', remind: true, time: null, zone: null });
    });
});
