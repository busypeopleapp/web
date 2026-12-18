import { zChatsPostMessageInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** Saying hello from Home: in which public channel, and the message. */
export const helloSchema = z.object({
    body: zChatsPostMessageInput.shape.body.trim().min(1),
    chat: z.string().min(1),
});
export type HelloValues = z.infer<typeof helloSchema>;
