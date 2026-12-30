import {
    characters,
    cutWords,
    joinReminderText,
    REMINDER_DESCRIPTION_MAX,
    REMINDER_TITLE_MAX,
    splitReminderText,
} from '@busypeople/lib/reminders/text';

import { describe, it } from 'vitest';

const LONG = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');

describe.concurrent('@busypeople/lib/reminders/text', () => {
    it.concurrent('counts an emoji as one character', ({ expect }) => {
        expect(characters('a🎉')).toBe(2);
    });

    it.concurrent('keeps a short text as the title', ({ expect }) => {
        expect(splitReminderText('  Call\nAnn ')).toEqual({
            description: '',
            note: 'Call Ann',
        });
        const exact = '🎉'.repeat(REMINDER_TITLE_MAX);
        expect(splitReminderText(exact)).toEqual({
            description: '',
            note: exact,
        });
    });

    it.concurrent(
        'cuts a long one between two words, all of it described',
        ({ expect }) => {
            const { description, note } = splitReminderText(LONG);
            expect(description).toBe(LONG);
            expect(characters(note)).toBeLessThanOrEqual(REMINDER_TITLE_MAX);
            expect(note.endsWith('…')).toBe(true);
            // A whole word before the ellipsis.
            expect(LONG.startsWith(`${note.slice(0, -1)} `)).toBe(true);
        },
    );

    it.concurrent('keeps the line breaks of the description', ({ expect }) => {
        const text = `First\n${LONG}`;
        const { description, note } = splitReminderText(text);
        expect(description).toBe(text);
        expect(note.startsWith('First word0')).toBe(true);
    });

    it.concurrent('cuts a word too long by itself', ({ expect }) => {
        const { note } = splitReminderText('x'.repeat(200));
        expect(note).toBe(`${'x'.repeat(REMINDER_TITLE_MAX - 1)}…`);
    });

    it.concurrent('cuts a description too long', ({ expect }) => {
        const { description } = splitReminderText('word '.repeat(2000));
        expect(characters(description)).toBeLessThanOrEqual(
            REMINDER_DESCRIPTION_MAX,
        );
        expect(cutWords('one two', 7)).toBe('one two');
        expect(cutWords('one two', 6)).toBe('one…');
    });

    it.concurrent('makes one note for an older server', ({ expect }) => {
        expect(joinReminderText('Call Ann', '')).toBe('Call Ann');
        expect(joinReminderText('Call Ann', 'About\nthe quote')).toBe(
            'Call Ann\nAbout\nthe quote',
        );
        // The title is the start of the description: not twice.
        const { description, note } = splitReminderText(LONG);
        expect(joinReminderText(note, description)).toBe(LONG);
        expect(
            characters(joinReminderText('Title', 'word '.repeat(400))),
        ).toBeLessThanOrEqual(1000);
    });
});
