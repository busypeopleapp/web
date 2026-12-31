import type { FormValue, FormValues } from '@busypeople/lib/chats/forms/read';

/** A bot's form, as React Hook Form holds it: by field name. */
export type BotFormFields = Record<string, FormValue | null | undefined>;

// The ids come from the integration: some (`constructor`) are also names
// every object has.
const PREFIX = 'in_';

/** The field that holds an input. */
export const fieldOf = (id: string) => `${PREFIX}${id}`;

/** The input that a field holds. */
export const idOf = (field: string) => field.slice(PREFIX.length);

/** Values by input, as fields. */
export const fieldsOf = (values: FormValues): BotFormFields =>
    Object.fromEntries(
        Object.entries(values).map(([id, value]) => [fieldOf(id), value]),
    );
