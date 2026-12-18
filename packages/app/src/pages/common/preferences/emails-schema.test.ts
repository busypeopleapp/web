import {
    emailPrefsKey,
    emailPrefsSchema,
    emailPrefsValues,
} from '@busypeople/app/pages/common/preferences/emails-schema';

import { describe, expect, it } from 'vitest';

const schema = emailPrefsSchema('bad time');

describe('emailPrefsSchema', () => {
    it('takes a daily time in HH:MM form', () => {
        expect(
            schema.safeParse({
                batched_per_day: 4,
                daily_time: '07:30',
                mode: 'daily',
            }).success,
        ).toBe(true);
    });

    it('refuses another time form, with the message given', () => {
        const result = schema.safeParse({
            batched_per_day: 4,
            daily_time: '7h30',
            mode: 'daily',
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.message).toBe('bad time');
    });

    it('keeps 1 to 24 emails a day', () => {
        const base = { daily_time: '08:00', mode: 'batched' as const };
        expect(schema.safeParse({ ...base, batched_per_day: 0 }).success).toBe(
            false,
        );
        expect(schema.safeParse({ ...base, batched_per_day: 25 }).success).toBe(
            false,
        );
        expect(schema.safeParse({ ...base, batched_per_day: 24 }).success).toBe(
            true,
        );
    });
});

describe('emailPrefsValues', () => {
    it('reads what the server says, defaults filled in', () => {
        expect(
            emailPrefsValues({
                batched_per_day: 6,
                daily_time: '09:15',
                mode: 'batched',
            }),
        ).toEqual({ batched_per_day: 6, daily_time: '09:15', mode: 'batched' });
        expect(
            emailPrefsValues({ batched_per_day: 0, daily_time: '', mode: 'x' }),
        ).toEqual({ batched_per_day: 4, daily_time: '08:00', mode: 'daily' });
    });
});

describe('emailPrefsKey', () => {
    it('changes with any value', () => {
        const base = { batched_per_day: 4, daily_time: '08:00', mode: 'daily' };
        expect(emailPrefsKey(base)).toBe(emailPrefsKey({ ...base }));
        expect(emailPrefsKey(base)).not.toBe(
            emailPrefsKey({ ...base, batched_per_day: 5 }),
        );
        expect(emailPrefsKey({ ...base, batched_per_day: null })).toBe(
            'daily|08:00|',
        );
    });
});
