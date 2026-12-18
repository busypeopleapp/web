import { pollOptionSchema } from '@busypeople/lib/chats/poll';

import { describe, it } from 'vitest';

describe('pollOptionSchema', () => {
    const schema = pollOptionSchema(['Pizza', 'Sushi'], { duplicate: 'twice' });

    it.concurrent('takes a new option, trimmed', ({ expect }) => {
        expect(schema.parse({ text: '  Tacos ' })).toEqual({ text: 'Tacos' });
    });

    it.concurrent('refuses an empty, long or existing one', ({ expect }) => {
        expect(schema.safeParse({ text: '  ' }).success).toBe(false);
        expect(schema.safeParse({ text: 'x'.repeat(201) }).success).toBe(false);
        expect(
            schema.safeParse({ text: ' pizza' }).error?.issues[0]?.message,
        ).toBe('twice');
    });
});
