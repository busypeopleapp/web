import { splitEmails } from '@busypeople/lib/guests/emails';
import { MAX_PAGE_INVITES } from '@busypeople/lib/guests/page-guests';

import * as z from 'zod';

const address = z.email();

interface IMessages {
    /** Says that this isn't an email address. */
    invalid: (text: string) => string;
    /** Says that there are too many addresses. */
    tooMany: (max: number) => string;
}

/** Inviting people to a page: their addresses as typed, one or several. */
export const pageGuestsSchema = ({ invalid, tooMany }: IMessages) =>
    z
        .object({ can_approve: z.boolean(), emails: z.string() })
        .superRefine(({ emails }, ctx) => {
            const list = splitEmails(emails);
            if (list.length === 0) {
                // Reported as missing, the error map translates it.
                ctx.addIssue({
                    code: 'invalid_type',
                    expected: 'string',
                    input: undefined,
                    path: ['emails'],
                });
                return;
            }
            const bad = list.filter((e) => !address.safeParse(e).success);
            const message = bad.length
                ? bad.map(invalid).join(' ')
                : list.length > MAX_PAGE_INVITES
                  ? tooMany(MAX_PAGE_INVITES)
                  : null;
            if (message) {
                ctx.addIssue({ code: 'custom', message, path: ['emails'] });
            }
        });
export type PageGuestsValues = z.infer<ReturnType<typeof pageGuestsSchema>>;
