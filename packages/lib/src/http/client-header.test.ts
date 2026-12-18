import { webClientHeader } from '@busypeople/lib/http/client-header';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/http/client-header', () => {
    it.concurrent('drops the v of a git tag', ({ expect }) => {
        expect(webClientHeader('v1.2.3')).toBe('web/1.2.3');
        expect(webClientHeader('v1.2.3-rc.1')).toBe('web/1.2.3-rc.1');
    });

    it.concurrent('keeps other versions as they are', ({ expect }) => {
        expect(webClientHeader('dev')).toBe('web/dev');
        expect(webClientHeader('1.2.3+build.4')).toBe('web/1.2.3+build.4');
        // Not a v before a number.
        expect(webClientHeader('vnext')).toBe('web/vnext');
    });

    it.concurrent(
        'leaves out a version the server would not keep',
        ({ expect }) => {
            expect(webClientHeader('')).toBe('web');
            expect(webClientHeader('1.2.3/4')).toBe('web');
            expect(webClientHeader('x'.repeat(33))).toBe('web');
        },
    );
});
