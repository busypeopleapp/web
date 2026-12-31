import {
    type BrokenRule,
    type FormItem,
    formInputs,
    type FormValue,
    type FormValues,
    type IForm,
    type IFormCondition,
    type IFormGroup,
    type IFormInput,
    isFormInput,
    isFormPicker,
} from '@busypeople/lib/chats/forms/read';
import { DateTime } from '@busypeople/lib/time/types';

/** The longest text of an input, in characters. */
const TEXT_MAX = 16_000;
/** The most items chosen in an input. */
const ITEMS_MAX = 200;
/** Forgives how computers write decimals: 0.3 is a multiple of 0.1. */
const STEP_TOLERANCE = 1e-9;

// What browsers take in an email input.
const EMAIL =
    /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
const PHONE = /^\+[1-9][0-9]{6,14}$/;
const DATE = /^\d{4}-\d\d-\d\d$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DATETIME =
    /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** How a value goes with the type of its input. */
type Fit =
    | { state: 'bad-format'; value: string }
    | { state: 'empty' }
    | { state: 'ok'; value: FormValue }
    | { state: 'wrong-type' };

const EMPTY: Fit = { state: 'empty' };
const WRONG: Fit = { state: 'wrong-type' };

const formatted = (value: string, ok: boolean): Fit => ({
    state: ok ? 'ok' : 'bad-format',
    value,
});

function isWebAddress(text: string): boolean {
    if (!/^https?:\/\/[^/?#]/i.test(text) || !URL.canParse(text)) return false;
    const url = new URL(text);
    return !url.username && !url.password;
}

/** The id of an option, or of an item of BusyPeople; null when neither. */
function choice(input: IFormInput, id: unknown): null | string {
    if (typeof id !== 'string') return null;
    if (input.type === 'select') {
        return input.options.some((o) => o.id === id) ? id : null;
    }
    return UUID.test(id) ? id.toLowerCase() : null;
}

function fitList(input: IFormInput, value: unknown): Fit {
    if (!Array.isArray(value)) return WRONG;
    if (!value.length) return EMPTY;
    const ids = value.map((one) => choice(input, one));
    if (ids.includes(null) || new Set(ids).size < ids.length) return WRONG;
    return { state: 'ok', value: ids as string[] };
}

function fitText(input: IFormInput, text: string): Fit {
    const trimmed = text.trim();
    if (!trimmed) return EMPTY;
    switch (input.type) {
        case 'date':
            return DATE.test(text) && DateTime.fromISO(text).isValid
                ? { state: 'ok', value: text }
                : WRONG;
        case 'datetime':
            return DATETIME.test(text) && DateTime.fromISO(text).isValid
                ? { state: 'ok', value: text }
                : WRONG;
        case 'email':
            return formatted(trimmed, EMAIL.test(trimmed));
        case 'multiline':
            return { state: 'ok', value: text.replace(/\r\n?/g, '\n') };
        case 'phone':
            return formatted(trimmed, PHONE.test(trimmed));
        case 'text':
            return formatted(text, !/[\r\n]/.test(text));
        case 'time':
            return TIME.test(text) ? { state: 'ok', value: text } : WRONG;
        case 'url':
            return formatted(trimmed, isWebAddress(trimmed));
        default: {
            const id = choice(input, text);
            return id === null ? WRONG : { state: 'ok', value: id };
        }
    }
}

/** A value as the integration gets it, and how it goes with the type. */
function fit(input: IFormInput, value: unknown): Fit {
    if (input.type === 'checkbox' || input.type === 'switch') {
        // Never empty: one that is missing is off.
        if (value === undefined || value === null) {
            return { state: 'ok', value: false };
        }
        return typeof value === 'boolean' ? { state: 'ok', value } : WRONG;
    }
    if (value === undefined || value === null) return EMPTY;
    if (input.type === 'number') {
        return typeof value === 'number' && Number.isFinite(value)
            ? { state: 'ok', value }
            : WRONG;
    }
    if (input.multiple) return fitList(input, value);
    return typeof value === 'string' ? fitText(input, value) : WRONG;
}

/** Orders two values of an input, of the same type. */
function compare(
    input: IFormInput,
    a: number | string,
    b: number | string,
): number {
    if (input.type === 'datetime') {
        return Date.parse(String(a)) - Date.parse(String(b));
    }
    return a === b ? 0 : a < b ? -1 : 1;
}

function same(input: IFormInput, a: FormValue, b: boolean | number | string) {
    if (Array.isArray(a)) return a.includes(String(b));
    if (typeof a !== typeof b) return false;
    // Ids are given back in lower case.
    if (isFormPicker(input.type)) return a === String(b).toLowerCase();
    return typeof a === 'boolean' || typeof b === 'boolean'
        ? a === b
        : compare(input, a, b) === 0;
}

/** What a form shows with the values given. */
export interface IShownForm {
    /** Its groups with something to show, and what they show. */
    groups: { group: IFormGroup; index: number; items: FormItem[] }[];
    /** How the value of each input shown goes with its type. */
    inputs: Map<string, { fit: Fit; input: IFormInput }>;
}

/**
 * Follows the conditions of a form, in order. What is hidden counts as
 * empty for the conditions that follow.
 */
export function shownForm(form: IForm, values: FormValues): IShownForm {
    const inputs: IShownForm['inputs'] = new Map();
    const holds = (test?: IFormCondition) => {
        if (!test) return true;
        const tested = inputs.get(test.input);
        const value =
            tested && 'value' in tested.fit ? tested.fit.value : undefined;
        if (test.filled !== undefined) {
            return (value !== undefined) === test.filled;
        }
        return (
            value !== undefined &&
            !!test.in?.some((wanted) => same(tested!.input, value, wanted))
        );
    };
    const groups: IShownForm['groups'] = [];
    form.groups.forEach((group, index) => {
        if (!holds(group.visibleIf)) return;
        const items = group.items.filter((item) => {
            if (!holds(item.visibleIf)) return false;
            if (isFormInput(item)) {
                const given = Object.hasOwn(values, item.id)
                    ? values[item.id]
                    : undefined;
                inputs.set(item.id, {
                    fit: fit(item, item.readonly ? item.value : given),
                    input: item,
                });
            }
            return true;
        });
        if (items.length) groups.push({ group, index, items });
    });
    return { groups, inputs };
}

const at = (bound: number | string, now: DateTime) => {
    if (bound === 'today') return now.toFormat('yyyy-MM-dd');
    if (bound === 'now') return now.toISO() ?? '';
    return bound;
};

function brokenRange(
    input: IFormInput,
    value: number | string,
    now: DateTime,
): BrokenRule[] {
    const { max, min, step } = input.rules;
    const out: BrokenRule[] = [];
    if (min !== undefined && compare(input, value, at(min, now)) < 0) {
        out.push('min');
    }
    if (max !== undefined && compare(input, value, at(max, now)) > 0) {
        out.push('max');
    }
    if (typeof value === 'number' && step !== undefined && step > 0) {
        const steps = (value - (typeof min === 'number' ? min : 0)) / step;
        const off = Math.abs(steps - Math.round(steps));
        if (off > STEP_TOLERANCE * Math.max(1, Math.abs(steps))) {
            out.push('step');
        }
    }
    return out;
}

/** The rules a value breaks, in the order an input shows them. */
function brokenRules(
    input: IFormInput,
    fit: Fit,
    strict: boolean,
    now: DateTime,
): BrokenRule[] {
    if (fit.state === 'wrong-type') return ['format'];
    if (fit.state === 'empty') {
        return input.required && strict ? ['required'] : [];
    }
    if (fit.state === 'bad-format' && strict) return ['format'];
    const { value } = fit;
    // Without validation: only that it isn't too long.
    const rules = strict ? input.rules : {};
    if (typeof value === 'boolean') {
        return strict && input.required && !value && input.type === 'checkbox'
            ? ['required']
            : [];
    }
    const out: BrokenRule[] = [];
    if (Array.isArray(value)) {
        if (value.length < (rules.minItems ?? 0)) out.push('min_items');
        if (value.length > Math.min(rules.maxItems ?? ITEMS_MAX, ITEMS_MAX)) {
            out.push('max_items');
        }
        return out;
    }
    if (
        typeof value === 'string' &&
        ['email', 'multiline', 'phone', 'text', 'url'].includes(input.type)
    ) {
        // Characters as a person counts them: an emoji is one.
        const length = Array.from(value).length;
        if (length < (rules.minLength ?? 0)) out.push('min_length');
        if (length > Math.min(rules.maxLength ?? TEXT_MAX, TEXT_MAX)) {
            out.push('max_length');
        }
        return out;
    }
    return strict ? brokenRange(input, value, now) : [];
}

/** What was filled in, checked. */
export interface ICheckedForm {
    /** The rules broken by input id, in order; empty: it can be sent. */
    broken: Record<string, BrokenRule[]>;
    /** What to send: without the empty and the hidden ones. */
    values: Record<string, FormValue>;
}

/**
 * Checks what a person filled in as the server does, except `pattern` and
 * whether the items picked are seen, which only the server tells.
 *
 * @param validate - False: only the types and the longest texts.
 * @param now - The moment, in the person's time zone.
 */
export function checkForm(
    form: IForm,
    values: FormValues,
    { now, validate = true }: { now: DateTime; validate?: boolean },
): ICheckedForm {
    const known = new Set(formInputs(form).map((input) => input.id));
    const broken: [string, BrokenRule[]][] = Object.keys(values)
        .filter((id) => !known.has(id))
        .map((id) => [id, ['unknown']]);
    const sent: [string, FormValue][] = [];
    for (const [id, { fit, input }] of shownForm(form, values).inputs) {
        if ('value' in fit) sent.push([id, fit.value]);
        // The integration gets its own value back, whatever it is.
        if (input.readonly) continue;
        const rules = brokenRules(input, fit, validate, now);
        if (rules.length) broken.push([id, rules]);
    }
    return {
        broken: Object.fromEntries(broken),
        values: Object.fromEntries(sent),
    };
}

/**
 * What a form starts with: the values of its inputs, or those submitted
 * before (`last`), an input shown and missing there being empty.
 */
export function startingValues(
    form: IForm,
    last?: FormValues | null,
): FormValues {
    const own = Object.fromEntries(
        formInputs(form).flatMap((input) =>
            input.value === undefined ? [] : [[input.id, input.value]],
        ),
    );
    if (!last) return own;
    const { inputs } = shownForm(form, last);
    const kept = Object.entries(own).filter(
        ([id]) => !inputs.has(id) || inputs.get(id)?.input.readonly,
    );
    return { ...Object.fromEntries(kept), ...last };
}

/**
 * What was typed, as the protocol writes it: a phone number without the
 * spaces, dots, dashes and brackets people put in it, `00` being `+`.
 */
export function tidyValues(form: IForm, values: FormValues): FormValues {
    const phones = new Set(
        formInputs(form)
            .filter((input) => input.type === 'phone')
            .map((input) => input.id),
    );
    return Object.fromEntries(
        Object.entries(values).map(([id, value]) => [
            id,
            phones.has(id) && typeof value === 'string'
                ? value
                      .replace(/[\s().\-\u2010-\u2015]/g, '')
                      .replace(/^00/, '+')
                : value,
        ]),
    );
}

/** Whether two sets of values are the same: nothing was typed between. */
export function sameValues(a: FormValues, b: FormValues): boolean {
    const filled = (values: FormValues) =>
        JSON.stringify(
            Object.entries(values)
                .filter(
                    ([, v]) =>
                        v !== '' &&
                        v !== false &&
                        !(Array.isArray(v) && !v.length),
                )
                .sort(([x], [y]) => (x < y ? -1 : 1)),
        );
    return filled(a) === filled(b);
}
