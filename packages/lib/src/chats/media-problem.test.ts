import { deviceProblemOf } from '@busypeople/lib/chats/media-problem';

import { describe, it } from 'vitest';

const error = (name: string) => new DOMException('failed', name);

describe.concurrent('@busypeople/lib/chats/media-problem', () => {
    it.concurrent('says refused when it was denied', ({ expect }) => {
        expect(deviceProblemOf(error('NotAllowedError'))).toBe('denied');
        expect(deviceProblemOf(error('SecurityError'))).toBe('denied');
    });

    it.concurrent('says missing when there is none', ({ expect }) => {
        expect(deviceProblemOf(error('NotFoundError'))).toBe('missing');
        expect(deviceProblemOf(error('OverconstrainedError'))).toBe('missing');
    });

    it.concurrent(
        'says busy when it is there but cannot start',
        ({ expect }) => {
            expect(deviceProblemOf(error('NotReadableError'))).toBe('busy');
            expect(deviceProblemOf(error('AbortError'))).toBe('busy');
        },
    );

    it.concurrent('says busy for anything else', ({ expect }) => {
        expect(deviceProblemOf(new TypeError('bad constraints'))).toBe('busy');
        expect(deviceProblemOf({ name: 'SomethingNew' })).toBe('busy');
        expect(deviceProblemOf('oops')).toBe('busy');
        expect(deviceProblemOf(null)).toBe('busy');
        expect(deviceProblemOf(undefined)).toBe('busy');
    });
});
