import * as z from 'zod';

/** The code a guest received, as typed: spaces left out ("123 456"). */
export const guestCodeSchema = (length: number) =>
    z.object({
        code: z
            .string()
            .transform((v) => v.replace(/\s+/g, ''))
            .pipe(z.string().min(1).min(length).max(length)),
    });
export type GuestCodeValues = z.input<ReturnType<typeof guestCodeSchema>>;

/** A guest's name, as the members will see it. */
export const guestNameSchema = z.object({
    name: z.string().trim().min(1).max(100),
});
export type GuestNameValues = z.infer<typeof guestNameSchema>;
