import {
    customReminderSchema,
    reminderIn,
} from '@busypeople/app/pages/workspace/chats/reminders-schema';

import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

const NOW = DateTime.fromISO('2026-11-30T23:50', { zone: 'Europe/Paris' });

describe('message reminders', () => {
    it('reads the quick choices', () => {
        expect(reminderIn(NOW, 20)).toEqual({
            date: '2026-12-01',
            time: '00:10',
        });
        expect(reminderIn(NOW, null)).toEqual({
            date: '2026-12-01',
            time: '09:00',
        });
    });

    it('takes a day and a time', () => {
        expect(
            customReminderSchema.safeParse({ date: NOW, time: '14:30' })
                .success,
        ).toBe(true);
        expect(
            customReminderSchema.safeParse({ date: NOW, time: '25:00' })
                .success,
        ).toBe(false);
    });
});
