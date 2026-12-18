import { zGuestPutPageApprovalInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/**
 * The decision on a page of someone outside the workspace, with a note:
 * needed to request changes (`needed` says so).
 */
export const guestApprovalSchema = (needed: string) =>
    z
        .object({
            decision: zGuestPutPageApprovalInput.shape.decision.unwrap(),
            note: zGuestPutPageApprovalInput.shape.note.unwrap().unwrap(),
        })
        .refine(
            ({ decision, note }) =>
                decision !== 'changes_requested' || note.trim() !== '',
            { message: needed, path: ['note'] },
        );
export type IGuestApprovalValues = z.infer<
    ReturnType<typeof guestApprovalSchema>
>;
