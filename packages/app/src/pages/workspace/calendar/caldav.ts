import { zCalendarsPostAppPasswordInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** A new app password: what it's for ("iPhone"), required. */
export const appPasswordSchema = z.object({
    name: zCalendarsPostAppPasswordInput.shape.name.trim().min(1),
});
export type IAppPasswordValues = z.infer<typeof appPasswordSchema>;
