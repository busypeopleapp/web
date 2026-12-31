import {
    type ActionTarget,
    readActionTarget,
} from '@busypeople/lib/chats/actions';
import {
    type FormText,
    type FormValue,
    type FormValues,
    type IForm,
    readForm,
    readFormText,
    readFormValue,
} from '@busypeople/lib/chats/forms/read';
import { startingValues } from '@busypeople/lib/chats/forms/values';
import { readFormZone } from '@busypeople/lib/chats/forms/zone';

/**
 * How far a form is: `opening` until the server knows it, then as the server
 * says. `canceled`, `done`, `expired` and `failed` are ends.
 */
export type FormState =
    'canceled' | 'done' | 'expired' | 'failed' | 'open' | 'opening' | 'waiting';

/** A form being filled in, as this app knows it. */
export interface IFormSession {
    /**
     * Grows with each answer of the integration: what it says (errors, a
     * message, no answer) is to be shown again.
     */
    answer: number;
    /** What the integration says of inputs, by id. */
    errors: Readonly<Record<string, FormText>>;
    /** The integration didn't answer in time: what was typed stays. */
    failed: boolean;
    /** The step to fill in; null before the first one. */
    form: IForm | null;
    /** The form's id; null until the server answers. */
    id: null | string;
    /** What the integration says of the whole, or at the end. */
    message: FormText | null;
    /** What to open at the end. */
    open: ActionTarget | null;
    /** What the step starts with: the values submitted last, else its own. */
    start: FormValues;
    state: FormState;
    /** Grows with each step: another form to draw. */
    step: number;
    /** The last submission; the next one is this plus one. */
    submission: number;
    /** A form this version of the app can't show. */
    unsupported: boolean;
    /**
     * The time zone of its days and moments, never the device's: the server
     * checks with this one. Null until the server says it.
     */
    zone: null | string;
}

/** A form as the server sends it (`ChatsFormOutput`). */
interface IFormOutput {
    errors?: unknown;
    failure?: unknown;
    form?: unknown;
    id: string;
    message?: unknown;
    open?: unknown;
    state: string;
    submission: number;
    time_zone?: unknown;
    values?: unknown;
}

const STATES: readonly string[] = [
    'canceled',
    'done',
    'failed',
    'open',
    'waiting',
] satisfies FormState[];

/** Whether a form is over, whatever way it ended. */
export function isFormOver(state: FormState): boolean {
    return ['canceled', 'done', 'expired', 'failed'].includes(state);
}

/**
 * A form whose button was just pressed, drawn at once when the button has
 * it.
 *
 * @param first - The form in the button, as sent; undefined without one.
 */
export function openingSession(first?: unknown): IFormSession {
    const form = first === undefined ? null : readForm(first);
    return {
        answer: 0,
        errors: {},
        failed: false,
        form,
        id: null,
        message: null,
        open: null,
        start: form ? startingValues(form) : {},
        state: 'opening',
        step: form ? 1 : 0,
        submission: 0,
        unsupported: first !== undefined && !form,
        zone: null,
    };
}

function readValues(value: unknown): FormValues | null {
    if (typeof value !== 'object' || value === null) return null;
    return Object.fromEntries(
        Object.entries(value).flatMap(([id, one]): [string, FormValue][] => {
            const read = readFormValue(one);
            return read === undefined ? [] : [[id, read]];
        }),
    );
}

function readErrors(value: unknown): Record<string, FormText> {
    if (typeof value !== 'object' || value === null) return {};
    return Object.fromEntries(
        Object.entries(value).flatMap(([id, error]): [string, FormText][] => {
            const text = readFormText(
                (error as null | { text?: unknown })?.text,
            );
            return text ? [[id, text]] : [];
        }),
    );
}

/** Whether the server's answer is older than what is known. */
function isLate(session: IFormSession, output: IFormOutput): boolean {
    if (session.state === 'opening') return false;
    if (isFormOver(session.state)) return true;
    return (
        output.submission < session.submission ||
        // Answered since: the submission's own reply came after.
        (output.submission === session.submission &&
            output.state === 'waiting' &&
            session.state === 'open')
    );
}

/**
 * The form once the server said how it is. The same object when nothing
 * changed, or when the answer is an old one.
 *
 * The next step replaces the form and what was typed; the same step, after
 * errors or without an answer, keeps both: the server then still has the
 * values submitted.
 */
export function nextSession(
    session: IFormSession,
    output: IFormOutput,
): IFormSession {
    if (isLate(session, output)) return session;
    const state = STATES.includes(output.state)
        ? (output.state as FormState)
        : 'failed';
    const next: IFormSession = {
        ...session,
        id: output.id,
        state,
        submission: output.submission,
        zone: readFormZone(output.time_zone) ?? session.zone,
    };
    if (state === 'done') {
        return {
            ...next,
            message: readFormText(output.message),
            open: readActionTarget(output.open),
        };
    }
    if (state !== 'open' && state !== 'waiting') return next;

    const given = output.form ?? null;
    const form = given === null ? null : readForm(given);
    const values = readValues(output.values);
    const submitted = output.submission > session.submission;
    // Another form, or the same one again: a step without values, after one
    // was submitted.
    const isNew =
        !!form &&
        (JSON.stringify(form) !== JSON.stringify(session.form) ||
            (!values &&
                state === 'open' &&
                (submitted || session.state === 'waiting')));
    if (isNew) {
        next.form = form;
        next.start = startingValues(form, values);
        next.step = session.step + 1;
    } else if (session.form && values) {
        next.start = startingValues(session.form, values);
    }
    next.unsupported = given !== null && !form;
    next.errors = {};
    next.failed = false;
    next.message = null;
    if (state === 'open') {
        next.errors = readErrors(output.errors);
        next.failed = !!output.failure;
        next.message = readFormText(output.message);
        const isAnswer =
            isNew || session.state !== 'open' || submitted || next.failed;
        if (isAnswer) next.answer = session.answer + 1;
        else if (JSON.stringify(next) === JSON.stringify(session)) {
            return session;
        }
    }
    return next;
}
