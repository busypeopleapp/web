import { appPasswordSchema } from '@busypeople/app/pages/workspace/calendar/caldav';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/app/pages/workspace/calendar/caldav', () => {
    it.concurrent('names app passwords', ({ expect }) => {
        expect(appPasswordSchema.parse({ name: ' iPhone ' })).toEqual({
            name: 'iPhone',
        });
        expect(appPasswordSchema.safeParse({ name: '  ' }).success).toBe(false);
        expect(
            appPasswordSchema.safeParse({ name: 'x'.repeat(101) }).success,
        ).toBe(false);
    });
});
