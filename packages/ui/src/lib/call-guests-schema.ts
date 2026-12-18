import { splitEmails } from '@busypeople/lib/guests/emails';

import * as z from 'zod';

const address = z.email();

interface IMessages {
    /** Says that this isn't an email address. */
    invalid: (text: string) => string;
    /** Says that there are too many addresses. */
    tooMany: (max: number) => string;
}

/**
 * Inviting people to a call: their addresses as typed, one or several, no
 * more new ones than there is `room` for (those `invited` already get a
 * new link).
 */
export const callGuestsSchema = (
    { invalid, tooMany }: IMessages,
    invited: readonly string[],
    room: number,
) =>
    z.object({
        emails: z.string().superRefine((text, ctx) => {
            const list = splitEmails(text);
            if (list.length === 0) {
                // Reported as missing, the error map translates it.
                ctx.addIssue({
                    code: 'invalid_type',
                    expected: 'string',
                    input: undefined,
                });
                return;
            }
            const bad = list.filter((e) => !address.safeParse(e).success);
            const added = list.filter((e) => !invited.includes(e));
            if (bad.length) {
                ctx.addIssue({
                    code: 'custom',
                    message: bad.map(invalid).join(' '),
                });
            } else if (added.length > room) {
                ctx.addIssue({ code: 'custom', message: tooMany(room) });
            }
        }),
    });
export type CallGuestsValues = z.infer<ReturnType<typeof callGuestsSchema>>;
