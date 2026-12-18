import * as z from 'zod';

/** Their safety code, pasted from elsewhere (a message, a mail). */
export const pastedCodeSchema = z.object({
    code: z.string().trim().min(1),
});
export type PastedCodeValues = z.infer<typeof pastedCodeSchema>;
