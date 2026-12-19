import {
    amendInCommand,
    isAmend,
} from '@busypeople/githooks/prepare-commit-msg';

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

    it.concurrent.for<[string, boolean | null]>([
        ['git commit --amend -m fix(ui): subject', true],
        ['git commit -m fix(ui): subject --amend', true],
        ['/usr/bin/git commit --amend --no-edit', true],
        ['git -c user.name=me -C /repo commit --amend -F msg.txt', true],
        ['git commit -m fix(ui): subject', false],
        ['git commit', false],
        ['sh .husky/prepare-commit-msg .git/COMMIT_EDITMSG message', null],
        ['node packages/githooks/src/prepare-commit-msg.ts', null],
        ['git rebase --continue', null],
        ['legit commit --amend', null],
    ])('amendInCommand(%s)', ([command, amend], { expect }) => {
        expect(amendInCommand(command)).toBe(amend);
    });
});
