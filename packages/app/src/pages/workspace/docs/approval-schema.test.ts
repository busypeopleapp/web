import {
    APPROVAL_DEFAULTS,
    approvalNote,
    approvalSchema,
} from '@busypeople/app/pages/workspace/docs/approval-schema';

import { describe, expect, it } from 'vitest';

describe('approval schema', () => {
    it('takes no note, or a short one', () => {
        expect(approvalSchema.safeParse(APPROVAL_DEFAULTS).success).toBe(true);
        expect(
            approvalSchema.safeParse({ note: 'x'.repeat(4001) }).success,
        ).toBe(false);
    });

    it('sends no blank note', () => {
        expect(approvalNote({ note: '  ' })).toBeNull();
        expect(approvalNote({ note: ' Fine ' })).toBe('Fine');
    });
});
