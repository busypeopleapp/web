import {
    type IFormSession,
    isFormOver,
    nextSession,
    openingSession,
} from '@busypeople/lib/chats/forms/session';

import { describe, it } from 'vitest';

const text = (en: string) => ({ en_US: en });

const form = (title: string, item: object = {}) => ({
    groups: [
        {
            items: [
                { id: 'a', label: text('A'), type: 'text', ...item },
                { id: 'send', label: text('Send'), type: 'submit' },
            ],
        },
    ],
    title: text(title),
    version: 1,
});

/** The server's answer, with what matters. */
const output = (fields: object) => ({
    errors: null,
    failure: null,
    form: form('One'),
    id: 'f',
    message: null,
    open: null,
    state: 'open',
    submission: 0,
    values: null,
    ...fields,
});

/** A form after these answers of the server. */
const after = (session: IFormSession, ...outputs: object[]) =>
    outputs.reduce<IFormSession>(
        (s, fields) => nextSession(s, output(fields)),
        session,
    );

const waiting = { state: 'waiting', submission: 1, values: { a: 'x' } };

describe('openingSession', () => {
    it.concurrent('draws the form of the button at once', ({ expect }) => {
        const session = openingSession(form('One', { value: 'v' }));
        expect(session.form?.title).toEqual(text('One'));
        expect(session.start).toEqual({ a: 'v' });
        expect(session.step).toBe(1);
    });

    it.concurrent('waits for a form, or says it is too new', ({ expect }) => {
        expect(openingSession()).toMatchObject({
            form: null,
            unsupported: false,
        });
        expect(openingSession({ ...form('One'), version: 2 })).toMatchObject({
            form: null,
            unsupported: true,
        });
    });
});

describe('nextSession', () => {
    it.concurrent('keeps the step drawn before the answer', ({ expect }) => {
        const session = after(openingSession(form('One')), {});
        expect(session).toMatchObject({ id: 'f', state: 'open', step: 1 });
    });

    it.concurrent('goes back to where the form was', ({ expect }) => {
        const session = after(openingSession(form('One')), {
            form: form('Two'),
            submission: 2,
            values: { a: 'typed' },
        });
        expect(session).toMatchObject({
            start: { a: 'typed' },
            step: 2,
            submission: 2,
        });
    });

    it.concurrent('shows the form an integration gives', ({ expect }) => {
        const session = after(openingSession(), {
            form: null,
            state: 'waiting',
        });
        expect(session).toMatchObject({ form: null, state: 'waiting' });
        expect(after(session, {})).toMatchObject({ state: 'open', step: 1 });
    });

    it.concurrent('goes to the next step, even the same form', ({ expect }) => {
        const session = after(openingSession(form('One')), {}, waiting);
        expect(session).toMatchObject({ state: 'waiting', step: 1 });
        expect(
            after(session, { form: form('Two'), submission: 1 }),
        ).toMatchObject({ start: {}, step: 2 });
        const again = after(session, { submission: 1 });
        expect(again.step).toBe(2);
        // Read again: nothing new.
        expect(after(again, { submission: 1 })).toBe(again);
    });

    it.concurrent('keeps the step to correct', ({ expect }) => {
        const session = after(openingSession(form('One')), {}, waiting, {
            errors: { a: { text: text('Wrong') } },
            message: text('Not sent'),
            submission: 1,
            values: { a: 'x' },
        });
        expect(session).toMatchObject({
            errors: { a: text('Wrong') },
            message: text('Not sent'),
            state: 'open',
            step: 1,
        });
        expect(session.answer).toBeGreaterThan(1);
    });

    it.concurrent('keeps the step without an answer', ({ expect }) => {
        const failure = {
            failure: 'timeout',
            submission: 1,
            values: { a: 'x' },
        };
        const session = after(
            openingSession(form('One')),
            {},
            waiting,
            failure,
        );
        expect(session).toMatchObject({ failed: true, step: 1 });
        // A late one is taken.
        expect(
            after(session, { form: form('Two'), submission: 1 }),
        ).toMatchObject({ failed: false, step: 2 });
    });

    it.concurrent('leaves out what comes late', ({ expect }) => {
        const session = after(openingSession(form('One')), {}, waiting, {
            form: form('Two'),
            submission: 1,
        });
        expect(after(session, waiting)).toBe(session);
        expect(after(session, {})).toBe(session);
    });

    it.concurrent('ends, with what to open', ({ expect }) => {
        const session = after(openingSession(form('One')), {}, waiting, {
            form: null,
            message: text('Created'),
            open: { number: 12, type: 'task' },
            state: 'done',
            submission: 1,
        });
        expect(session).toMatchObject({
            message: text('Created'),
            open: { number: 12, type: 'task' },
            state: 'done',
        });
        expect(isFormOver(session.state)).toBe(true);
        expect(after(session, waiting)).toBe(session);
    });
});

describe('what a step starts with again', () => {
    it.concurrent('is what was submitted last', ({ expect }) => {
        const one = { form: form('One', { value: 'v' }) };
        const first = openingSession(one.form);
        const sent = after(first, one, { ...one, ...waiting });
        expect(sent.start).toEqual({ a: 'x' });
        const late = after(sent, {
            ...one,
            ...waiting,
            failure: 'timeout',
            state: 'open',
        });
        expect(late).toMatchObject({ start: { a: 'x' }, step: 1 });
        const next = after(late, {
            form: form('Two', { value: 'w' }),
            submission: 2,
        });
        expect(next).toMatchObject({ start: { a: 'w' }, step: 2 });
    });

    it.concurrent('follows the zone the server says', ({ expect }) => {
        const first = openingSession(form('One'));
        expect(first.zone).toBeNull();
        const open = after(first, { time_zone: 'Asia/Tokyo' });
        expect(open.zone).toBe('Asia/Tokyo');
        expect(after(open, { time_zone: 'UTC' }).zone).toBe('UTC');
    });
});
