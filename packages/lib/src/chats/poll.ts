import { zChatsPostPollOptionInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** Longest poll option (the server's limit). */
const OPTION_MAX = 200;

/**
 * The form adding an option to a poll: up to 200 characters, not one of
 * its options already (case and spaces aside).
 */
export function pollOptionSchema(
    existing: string[],
    messages: { duplicate: string },
) {
    const taken = new Set(existing.map((o) => o.trim().toLowerCase()));
    return zChatsPostPollOptionInput.extend({
        text: z
            .string()
            .trim()
            .min(1)
            .max(OPTION_MAX)
            .refine(
                (text) => !taken.has(text.toLowerCase()),
                messages.duplicate,
            ),
    });
}
export type PollOptionValues = z.infer<ReturnType<typeof pollOptionSchema>>;
