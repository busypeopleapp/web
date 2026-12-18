import type { WorkspacesPatchMyMemberInput } from '@busypeople/server/client/api';
import { zWorkspacesPatchMyMemberInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** The member's position in the workspace, as their form edits it. */
export const positionSchema = z.object({
    position: zWorkspacesPatchMyMemberInput.shape.position.unwrap().unwrap(),
});
export type PositionValues = z.infer<typeof positionSchema>;

/** The form's value from a member (none: empty). */
export function positionValues(member: {
    position?: null | string;
}): PositionValues {
    return { position: member.position ?? '' };
}

/** What to send: trimmed; empty clears it. */
export function toPositionInput(
    values: PositionValues,
): WorkspacesPatchMyMemberInput {
    return { position: values.position.trim() || null };
}
