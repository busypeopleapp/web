import { zWorkspacesMemberDataInput } from '@busypeople/server/zod/zod.gen';

import type * as z from 'zod';

/**
 * The confirmation of erasing one's own data from a workspace: its slug,
 * typed again. `message` says it doesn't match.
 *
 * @param slug - The workspace's slug.
 * @param message - Said when what's typed isn't the slug.
 */
export function eraseMyDataSchema(slug: string, message: string) {
    return zWorkspacesMemberDataInput.extend({
        confirm: zWorkspacesMemberDataInput.shape.confirm.refine(
            (v) => v.trim() === slug,
            { message },
        ),
    });
}

export type EraseMyDataValues = z.infer<ReturnType<typeof eraseMyDataSchema>>;
