import {
    type ActionStyle,
    type IActionIcon,
    readActionIcon,
} from '@busypeople/lib/chats/actions';

/**
 * The forms that the buttons of bots' messages open (bot forms protocol,
 * version 1): what they are made of, read from what the server sends. The
 * server checked them: only what this version can't show is refused here.
 */

/** The version of the forms this app knows. */
const VERSION = 1;

/** The language every text has. */
const DEFAULT_LOCALE = 'en_US';

const INPUT_TYPES = [
    'chat',
    'checkbox',
    'date',
    'datetime',
    'email',
    'label',
    'member',
    'multiline',
    'number',
    'page',
    'phone',
    'project',
    'select',
    'switch',
    'text',
    'time',
    'url',
] as const;
export type FormInputType = (typeof INPUT_TYPES)[number];

/** The inputs that choose items of BusyPeople. */
export type FormPickerType = 'chat' | 'label' | 'member' | 'page' | 'project';

const PICKER_TYPES: ReadonlySet<string> = new Set<FormPickerType>([
    'chat',
    'label',
    'member',
    'page',
    'project',
]);

/** The rules a form can word itself, in the order an input shows them. */
export const FORM_RULES = [
    'required',
    'format',
    'min_length',
    'max_length',
    'pattern',
    'min',
    'max',
    'step',
    'min_items',
    'max_items',
] as const;
export type FormRule = (typeof FORM_RULES)[number];

/** What a value may break, the server's own rules included. */
export type BrokenRule = 'bot_access' | 'not_found' | 'unknown' | FormRule;

const CALLOUTS = ['danger', 'info', 'success', 'tip', 'warning'] as const;
export type FormCallout = (typeof CALLOUTS)[number];

const STYLES = ['danger', 'info', 'primary'] as const;

/** A text by locale (`en_US`, `fr_FR`), always in English at least. */
export type FormText = Readonly<Record<string, string>>;

/** What an input holds; none when it is empty. */
export type FormValue = boolean | number | string | string[];

/** What inputs hold, by input id. */
export type FormValues = Readonly<Record<string, FormValue>>;

/** Shows an item depending on an input placed before it: one test. */
export interface IFormCondition {
    filled?: boolean;
    /** One of these: a single one for `equals`. */
    in?: (boolean | number | string)[];
    input: string;
}

export interface IFormRules {
    /** A number, a date (or `today`), a time or a datetime (or `now`). */
    max?: number | string;
    maxItems?: number;
    maxLength?: number;
    min?: number | string;
    minItems?: number;
    minLength?: number;
    step?: number;
}

export interface IFormOption {
    description?: FormText;
    id: string;
    label: FormText;
}

export interface IFormInput {
    display: 'menu' | 'options';
    help?: FormText;
    id: string;
    label: FormText;
    /** What the integration says when a rule is broken. */
    messages: Partial<Record<FormRule, FormText>>;
    multiple: boolean;
    options: IFormOption[];
    placeholder?: FormText;
    /** The project whose labels a `label` input shows. */
    project?: string;
    readonly: boolean;
    required: boolean;
    rules: IFormRules;
    type: FormInputType;
    /** What it starts with. */
    value?: FormValue;
    visibleIf?: IFormCondition;
}

export interface IFormInfo {
    callout?: FormCallout;
    /** Light Markdown. */
    text: FormText;
    type: 'info';
    visibleIf?: IFormCondition;
}

export interface IFormSubmit {
    /** A question asked before sending. */
    confirm?: FormText;
    icon?: IActionIcon;
    id: string;
    label: FormText;
    style?: ActionStyle;
    type: 'submit';
    /** False: sends without checking the rules (Back, Skip). */
    validate: boolean;
    visibleIf?: IFormCondition;
    /** Shown while the integration works. */
    waiting?: FormText;
}

export interface IFormCancel {
    icon?: IActionIcon;
    type: 'cancel';
    visibleIf?: undefined;
}

export type FormItem = IFormCancel | IFormInfo | IFormInput | IFormSubmit;

export interface IFormGroup {
    collapsed: boolean;
    description?: FormText;
    items: FormItem[];
    title?: FormText;
    visibleIf?: IFormCondition;
}

export interface IForm {
    description?: FormText;
    groups: IFormGroup[];
    title: FormText;
}

/** Something this version of the app can't show. */
class UnknownFormError extends Error {}

type Fields = Record<string, unknown>;

function fields(value: unknown): Fields {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        return value as Fields;
    }
    throw new UnknownFormError('not an object');
}

function list(value: unknown): unknown[] {
    if (Array.isArray(value)) return value;
    throw new UnknownFormError('not a list');
}

function string(value: unknown): string {
    if (typeof value === 'string' && value) return value;
    throw new UnknownFormError('not a text');
}

function known<T extends string>(all: readonly T[], value: unknown) {
    return all.find((one) => one === value);
}

const isSet = (value: unknown) => value !== undefined && value !== null;

/**
 * A text by locale, its languages sorted (two copies of a form are the
 * same); null when it isn't one.
 */
export function readFormText(value: unknown): FormText | null {
    if (typeof value !== 'object' || value === null) return null;
    const entries = Object.entries(value)
        .filter((entry): entry is [string, string] =>
            Boolean(typeof entry[1] === 'string' && entry[1]),
        )
        .sort(([a], [b]) => (a < b ? -1 : 1));
    const text = Object.fromEntries(entries);
    return Object.hasOwn(text, DEFAULT_LOCALE) ? text : null;
}

function text(value: unknown): FormText {
    const read = readFormText(value);
    if (!read) throw new UnknownFormError('not a text by language');
    return read;
}

const optionalText = (value: unknown) =>
    isSet(value) ? text(value) : undefined;

function condition(value: unknown): IFormCondition | undefined {
    if (!isSet(value)) return undefined;
    const { equals, filled, in: among, input } = fields(value);
    const one = { input: string(input) };
    if (typeof filled === 'boolean') return { ...one, filled };
    const wanted = isSet(equals) ? [equals] : list(among);
    return {
        ...one,
        in: wanted.map((v) => {
            if (
                typeof v === 'boolean' ||
                typeof v === 'number' ||
                typeof v === 'string'
            ) {
                return v;
            }
            throw new UnknownFormError('not a value to compare with');
        }),
    };
}

const number = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const bound = (value: unknown) =>
    typeof value === 'string' && value ? value : number(value);

function readRules(value: unknown): IFormRules {
    if (!isSet(value)) return {};
    // `pattern` is left to the server: an expression of Go, which JavaScript
    // may read another way, or never finish.
    const rules = fields(value);
    return {
        max: bound(rules.max),
        maxItems: number(rules.max_items),
        maxLength: number(rules.max_length),
        min: bound(rules.min),
        minItems: number(rules.min_items),
        minLength: number(rules.min_length),
        step: number(rules.step),
    };
}

function readMessages(value: unknown): IFormInput['messages'] {
    if (!isSet(value)) return {};
    const given = fields(value);
    const out: IFormInput['messages'] = {};
    for (const rule of FORM_RULES) {
        if (isSet(given[rule])) out[rule] = text(given[rule]);
    }
    return out;
}

/** A value an input can start with, as the server sends it. */
export function readFormValue(value: unknown): FormValue | undefined {
    if (typeof value === 'boolean' || typeof value === 'string') return value;
    if (Array.isArray(value)) {
        return value.filter((v): v is string => typeof v === 'string');
    }
    return number(value);
}

function readOption(value: unknown): IFormOption {
    const { description, id, label } = fields(value);
    return {
        description: optionalText(description),
        id: string(id),
        label: text(label),
    };
}

function readItem(value: unknown): FormItem {
    const item = fields(value);
    const visibleIf = condition(item.visible_if);
    switch (item.type) {
        case 'cancel':
            return { icon: readActionIcon(item.icon), type: 'cancel' };
        case 'info':
            return {
                callout: known(CALLOUTS, item.callout),
                text: text(item.text),
                type: 'info',
                visibleIf,
            };
        case 'submit':
            return {
                confirm: optionalText(item.confirm),
                icon: readActionIcon(item.icon),
                id: string(item.id),
                label: text(item.label),
                style: known(STYLES, item.style),
                type: 'submit',
                validate: item.validate !== false,
                visibleIf,
                waiting: optionalText(item.waiting),
            };
    }
    const type = known(INPUT_TYPES, item.type);
    if (!type) throw new UnknownFormError('unknown type');
    return {
        display: item.display === 'options' ? 'options' : 'menu',
        help: optionalText(item.help),
        id: string(item.id),
        label: text(item.label),
        messages: readMessages(item.messages),
        multiple: item.multiple === true,
        options: type === 'select' ? list(item.options).map(readOption) : [],
        placeholder: optionalText(item.placeholder),
        project: type === 'label' ? string(item.project) : undefined,
        readonly: item.readonly === true,
        required: item.required === true,
        rules: readRules(item.rules),
        type,
        value: readFormValue(item.value),
        visibleIf,
    };
}

function readGroup(value: unknown): IFormGroup {
    const group = fields(value);
    return {
        collapsed: group.collapsed === true && isSet(group.title),
        description: optionalText(group.description),
        items: list(group.items).map(readItem),
        title: optionalText(group.title),
        visibleIf: condition(group.visible_if),
    };
}

/**
 * A form to show; null when this version of the app can't show all of it
 * (another version, a type it doesn't know): never a part of it.
 */
export function readForm(value: unknown): IForm | null {
    try {
        const form = fields(value);
        if (form.version !== VERSION) return null;
        return {
            description: optionalText(form.description),
            groups: list(form.groups).map(readGroup),
            title: text(form.title),
        };
    } catch (err) {
        if (err instanceof UnknownFormError) return null;
        throw err;
    }
}

/** A text in the reader's language (`fr_FR`), else in English. */
export function formText(text: FormText, locale?: string): string {
    return locale && Object.hasOwn(text, locale)
        ? text[locale]
        : text[DEFAULT_LOCALE];
}

export function isFormInput(item: FormItem): item is IFormInput {
    return !['cancel', 'info', 'submit'].includes(item.type);
}

export function isFormButton(
    item: FormItem,
): item is IFormCancel | IFormSubmit {
    return item.type === 'cancel' || item.type === 'submit';
}

/** Whether an input chooses items of BusyPeople. */
export function isFormPicker(type: FormInputType): type is FormPickerType {
    return PICKER_TYPES.has(type);
}

/** Every input of a form, hidden ones too. */
export function formInputs(form: IForm): IFormInput[] {
    return form.groups.flatMap((group) => group.items.filter(isFormInput));
}
