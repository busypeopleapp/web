import {
    type FormValues,
    formInputs,
    type IForm,
} from '@busypeople/lib/chats/forms/read';
import { DateTime } from '@busypeople/lib/time/types';

import { IANAZone } from 'luxon';

/** As the protocol writes a `datetime`: its offset is the zone's then. */
const FORMAT = "yyyy-MM-dd'T'HH:mm:ssZZ";

/**
 * The time zone a form follows, as the server says; UTC for one this
 * device doesn't know. Null until the server says it.
 */
export function readFormZone(name: unknown): null | string {
    if (typeof name !== 'string' || !name) return null;
    return IANAZone.isValidZone(name) ? name : 'UTC';
}

/**
 * Whether a form can't be checked before its time zone is known: it asks
 * for a moment, or for a day before or after today.
 */
export function needsZone(form: IForm): boolean {
    return formInputs(form).some(
        ({ rules, type }) =>
            type === 'datetime' ||
            (type === 'date' &&
                (rules.min === 'today' || rules.max === 'today')),
    );
}

/** The moment of a `datetime`, in the form's zone; null when it isn't one. */
export function readMoment(value: unknown, zone: string): DateTime | null {
    if (typeof value !== 'string' || !value) return null;
    const at = DateTime.fromISO(value, { zone });
    return at.isValid ? at : null;
}

/** A moment as the protocol writes it, with the offset of the form's zone. */
export function writeMoment(at: DateTime, zone: string): string {
    return at.setZone(zone).toFormat(FORMAT);
}

/** The values with every `datetime` written with the form's zone. */
export function zonedValues(
    form: IForm,
    values: FormValues,
    zone: string,
): FormValues {
    const moments = new Set(
        formInputs(form)
            .filter((input) => input.type === 'datetime')
            .map((input) => input.id),
    );
    return Object.fromEntries(
        Object.entries(values).map(([id, value]) => {
            const at = moments.has(id) ? readMoment(value, zone) : null;
            return [id, at ? writeMoment(at, zone) : value];
        }),
    );
}
