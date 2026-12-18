import { isAmend } from '@busypeople/githooks/prepare-commit-msg';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/githooks/prepare-commit-msg', () => {
    it.concurrent.for<[string | undefined, string | undefined, boolean]>([
        ['commit', 'abc123', true],
        ['commit', 'def456', false],
        ['message', undefined, false],
        ['template', undefined, false],
        [undefined, undefined, false],
    ])('isAmend(%s, %s)', ([source, sha, amend], { expect }) => {
        expect(isAmend(source, sha, 'abc123')).toBe(amend);
    });
});
