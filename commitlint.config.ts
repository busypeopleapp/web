import { VALID_SCOPES } from '@busypeople/githooks/scopes';

// Validation only: packages/githooks/src/commit-msg.ts then fixes the scopes
// for the staged files.
export default {
    extends: ['@commitlint/config-conventional'],
    rules: {
        'scope-enum': [2, 'always', [...VALID_SCOPES]],
    },
};
