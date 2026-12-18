import {
    answersFor,
    eventLink,
    formatLength,
    guestCounts,
} from '@busypeople/lib/calendars/event-info';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/calendars/event-info', () => {
    it.concurrent('finds the link, the location first', ({ expect }) => {
        expect(eventLink('https://meet.example.com/abc', null)).toBe(
            'https://meet.example.com/abc',
        );
        expect(
            eventLink(
                'Room 2',
                'Join (https://zoom.example.com/j/123?pwd=x). Thanks.',
            ),
        ).toBe('https://zoom.example.com/j/123?pwd=x');
        expect(eventLink('Room 2', 'No link here.')).toBeNull();
        expect(eventLink(undefined, undefined)).toBeNull();
    });

    it.concurrent('counts who comes, and maybe', ({ expect }) => {
        expect(
            guestCounts([
                { answer: 'accepted' },
                { answer: 'accepted' },
                { answer: 'tentative' },
                { answer: 'declined' },
                { answer: 'needs_action' },
            ]),
        ).toEqual({ maybe: 1, yes: 2 });
        expect(guestCounts(undefined)).toEqual({ maybe: 0, yes: 0 });
    });

    it.concurrent('writes lengths short', ({ expect }) => {
        expect(formatLength(45)).toBe('45 min');
        expect(formatLength(60)).toBe('1 h');
        expect(formatLength(90)).toBe('1 h 30');
        expect(formatLength(125)).toBe('2 h 05');
        expect(formatLength(48 * 60)).toBe('2 d');
    });

    it.concurrent('reads answers for one occurrence', ({ expect }) => {
        const attendees = [
            { answer: 'accepted', user: 'ann' },
            { answer: 'needs_action', user: 'bob' },
        ];
        // Ann declined the one of the 30th only, written another way.
        const own = [
            {
                answer: 'declined',
                comment: 'Away',
                occurrence: '2026-11-30T09:00:00Z',
                user: 'ann',
            },
        ];
        expect(answersFor(attendees, own, '2026-11-30T10:00:00+01:00')).toEqual(
            [
                { answer: 'declined', comment: 'Away', user: 'ann' },
                { answer: 'needs_action', comment: undefined, user: 'bob' },
            ],
        );
        expect(
            answersFor(attendees, own, '2026-12-07T09:00:00Z').map(
                (a) => a.answer,
            ),
        ).toEqual(['accepted', 'needs_action']);
    });
});
