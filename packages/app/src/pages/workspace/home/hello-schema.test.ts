import { helloSchema } from '@busypeople/app/pages/workspace/home/hello-schema';

import { describe, expect, it } from 'vitest';

describe.concurrent('@busypeople/app/pages/workspace/home/hello-schema', () => {
    it('accepts a message in a channel', () => {
        expect(
            helloSchema.safeParse({ body: ' Hi! ', chat: 'c1' }).data,
        ).toEqual({ body: 'Hi!', chat: 'c1' });
    });

    it('refuses an empty message', () => {
        expect(helloSchema.safeParse({ body: '   ', chat: 'c1' }).success).toBe(
            false,
        );
    });

    it('refuses a message without a channel', () => {
        expect(helloSchema.safeParse({ body: 'Hi', chat: '' }).success).toBe(
            false,
        );
    });
});
