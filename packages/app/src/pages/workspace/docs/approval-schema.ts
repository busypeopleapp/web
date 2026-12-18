import { zDocumentsPutApprovalInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** A decision on a page being written: its note (the decision is the button). */
export const approvalSchema = zDocumentsPutApprovalInput.pick({ note: true });
export type ApprovalValues = z.infer<typeof approvalSchema>;

/** No note yet. */
export const APPROVAL_DEFAULTS: ApprovalValues = { note: '' };

/** The note to send: none when blank. */
export function approvalNote(values: ApprovalValues): null | string {
    return values.note?.trim() || null;
}
