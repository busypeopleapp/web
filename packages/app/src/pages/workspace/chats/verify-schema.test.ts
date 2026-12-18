import { pastedCodeSchema } from '@busypeople/app/pages/workspace/chats/verify-schema';

import { describe, it } from 'vitest';

describe('a pasted safety code', () => {
    it.concurrent('takes some text, not an empty one', ({ expect }) => {
        expect(
            pastedCodeSchema.safeParse({ code: '08795 37309' }).success,
        ).toBe(true);
        expect(pastedCodeSchema.safeParse({ code: '   ' }).success).toBe(false);
    });
});
