import { eraseMyDataSchema } from '@busypeople/app/pages/common/erase-my-data/schema';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/app/pages/common/erase-my-data/schema', () => {
    const schema = eraseMyDataSchema('acme', 'not the slug');

    it.concurrent('takes the workspace’s slug', ({ expect }) => {
        expect(schema.safeParse({ confirm: 'acme' }).success).toBe(true);
        expect(schema.safeParse({ confirm: ' acme ' }).success).toBe(true);
    });

    it.concurrent('refuses anything else', ({ expect }) => {
        const res = schema.safeParse({ confirm: 'Acme' });
        expect(res.success).toBe(false);
        expect(res.error?.issues[0].message).toBe('not the slug');
        expect(schema.safeParse({ confirm: '' }).success).toBe(false);
    });
});
