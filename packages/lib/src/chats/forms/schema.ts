import type {
    BrokenRule,
    FormValue,
    FormValues,
    IForm,
    IFormInput,
} from '@busypeople/lib/chats/forms/read';
import { formInputs } from '@busypeople/lib/chats/forms/read';
import { checkForm } from '@busypeople/lib/chats/forms/values';
import type { DateTime } from '@busypeople/lib/time/types';

import * as z from 'zod';

/**
 * The Zod schema of a bot's form, built from its description: it takes what
 * was filled in, by input id, and gives what to send. One issue per input,
 * for the first rule it breaks, with this rule in `params.rule`.
 *
 * One check for the whole form rather than a schema by input: what an input
 * must follow depends on the ones before it (`visible_if`).
 *
 * @param form - The form, as read.
 * @param options - The moment (`now`, in the person's time zone), what to
 *                  say of a broken rule (`text`), and whether the button
 *                  pressed checks the rules (`validate`).
 */
export function botFormSchema(
    form: IForm,
    {
        now,
        text,
        validate = true,
    }: {
        now: DateTime;
        text?: (input: IFormInput, rule: BrokenRule) => string;
        validate?: boolean;
    },
) {
    const inputs = new Map(formInputs(form).map((one) => [one.id, one]));
    return z
        .custom<FormValues>((v) => typeof v === 'object' && v !== null)
        .transform((given, context): Record<string, FormValue> => {
            const { broken, values } = checkForm(form, given, {
                now,
                validate,
            });
            for (const [id, rules] of Object.entries(broken)) {
                const input = inputs.get(id);
                context.addIssue({
                    code: 'custom',
                    message: input && text ? text(input, rules[0]) : rules[0],
                    params: { rule: rules[0] },
                    path: [id],
                });
            }
            return values;
        });
}
