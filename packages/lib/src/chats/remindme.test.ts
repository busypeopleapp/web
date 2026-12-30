import { parseReminder, parseRemindMe } from '@busypeople/lib/chats/remindme';
import {
    isRemindCommand,
    readRemindCommand,
} from '@busypeople/lib/chats/remindme-command';

import { describe, expect, it } from 'vitest';

// Monday 30 November 2026, 11:00 in Paris.
const NOW = new Date('2026-11-30T10:00:00Z');
const ZONE = 'Europe/Paris';
const parse = (text: string) => parseRemindMe(text, NOW, ZONE);
const reminder = (text: string) => {
    const result = parse(text);
    if (!('reminder' in result)) throw new Error(result.error);
    const { date, note, time } = result.reminder;
    return { date, note, time };
};

describe('/remindme', () => {
    it('is recognised at the start only', () => {
        expect(isRemindCommand('/remindme call Bob tomorrow')).toBe(true);
        expect(isRemindCommand('  /REMINDME')).toBe(true);
        expect(isRemindCommand('/remindmeplease')).toBe(false);
        expect(isRemindCommand('please /remindme')).toBe(false);
    });

    it('reads English', () => {
        expect(reminder('/remindme me to call Bob tomorrow at 9am')).toEqual({
            date: '2026-12-01',
            note: 'call Bob',
            time: '09:00',
        });
        expect(reminder('/remindme stretch in 20 minutes')).toEqual({
            date: '2026-11-30',
            note: 'stretch',
            time: '11:20',
        });
    });

    it('reads French', () => {
        expect(reminder('/remindme appeler Bob lundi 14h')).toEqual({
            date: '2026-11-30',
            note: 'appeler Bob',
            time: '14:00',
        });
        expect(reminder('/remindme moi payer le loyer le 24 décembre')).toEqual(
            {
                date: '2026-12-24',
                note: 'payer le loyer',
                time: null,
            },
        );
    });

    it('refuses no date, or a time past', () => {
        expect(parse('/remindme call Bob')).toEqual({ error: 'no-date' });
        expect(parse('/remindme call Bob today at 8am')).toEqual({
            error: 'past',
        });
        // No time: 9:00 that day, already past at 11:00.
        expect(parse('/remindme call Bob today')).toEqual({ error: 'past' });
    });
});

const PAUL = '01a2167c-a2bc-7034-91e6-8e15730d9010';
const ME = '01a2167c-a2bc-7034-91e6-8e15730d9011';

describe('/remind', () => {
    it('is a command, as /remindme is', () => {
        expect(isRemindCommand('/remind <@x> hi')).toBe(true);
        expect(isRemindCommand('/reminder')).toBe(false);
    });

    it('reads for whom', () => {
        expect(
            readRemindCommand(`/remind <@${PAUL}> call tomorrow`, ME),
        ).toEqual({
            body: 'call tomorrow',
            target: { id: PAUL, kind: 'member' },
        });
        expect(readRemindCommand('/remind me to call tomorrow', ME)).toEqual({
            body: 'to call tomorrow',
            target: { kind: 'me' },
        });
        expect(readRemindCommand(`/remind <@${ME}> call`, ME)?.target).toEqual({
            kind: 'me',
        });
        expect(readRemindCommand('/remindme call', ME)?.target).toEqual({
            kind: 'me',
        });
        expect(readRemindCommand('/remind @channel call', ME)?.target).toEqual({
            kind: 'group',
        });
        expect(readRemindCommand('/remind call', ME)?.target).toEqual({
            kind: 'nobody',
        });
        expect(readRemindCommand('hello', ME)).toBeNull();
    });

    it('tells a moment from now from a time of day', () => {
        const at = (text: string) => {
            const result = parseReminder(text, NOW, ZONE);
            if (!('reminder' in result)) throw new Error(result.error);
            return result.reminder.relative;
        };
        expect(at('stretch in 20 minutes')).toBe(true);
        expect(at('étirements dans 2 heures')).toBe(true);
        expect(at('call tomorrow at 9am')).toBe(false);
    });

    it('keeps the line breaks of a long text', () => {
        const result = parseReminder(
            'call Bob  about\n the quote  tomorrow at 9am',
            NOW,
            ZONE,
        );
        expect('reminder' in result && result.reminder.note).toBe(
            'call Bob about\nthe quote',
        );
    });
});
