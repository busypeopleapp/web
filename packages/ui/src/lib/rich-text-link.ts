import { normalizeHref } from '@busypeople/lib/documents/links';

import * as z from 'zod';

/** The longest link text typed in the link dialog. */
const MAX_LINK_TEXT = 500;

/**
 * The link dialog's fields: an address the server takes once completed
 * (`https://` added…), and an optional text, the address otherwise.
 * `invalid` is the message for an address it can't take.
 */
export function linkSchema(invalid: string) {
    return z
        .object({
            href: z.string(),
            text: z.string().max(MAX_LINK_TEXT),
        })
        .superRefine((values, ctx) => {
            if (values.href.trim() === '') {
                // Reported as missing: the error map translates it.
                ctx.addIssue({
                    code: 'invalid_type',
                    expected: 'string',
                    input: undefined,
                    path: ['href'],
                });
            } else if (!normalizeHref(values.href)) {
                ctx.addIssue({
                    code: 'custom',
                    message: invalid,
                    path: ['href'],
                });
            }
        });
}
export type LinkValues = z.infer<ReturnType<typeof linkSchema>>;
