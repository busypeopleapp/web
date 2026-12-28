import {
    callJoiners,
    chooseJoiner,
    eventCallTarget,
    isSameEventCall,
    readEventCallChange,
} from '@busypeople/lib/calendars/event-call';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/calendars/event-call', () => {
    it.concurrent('finds whose call an occurrence has', ({ expect }) => {
        const start = '2026-12-17T09:00:00Z';
        expect(eventCallTarget({ event: 'e1', start })).toEqual({
            event: 'e1',
        });
        // Of a series, moved on its own: its original start.
        expect(
            eventCallTarget({
                event: 'changed',
                recurrence_id: start,
                series: 's1',
                start: '2026-12-17T11:00:00Z',
            }),
        ).toEqual({ event: 's1', occurrence: start });
    });

    it.concurrent('reads the live changes of calls only', ({ expect }) => {
        const data = { call: 'c1', event: 'e1' };
        expect(readEventCallChange({ data, type: 'event.call_ended' })).toEqual(
            { ...data, botLeft: null, ended: true, occurrence: undefined },
        );
        expect(
            readEventCallChange({ data, type: 'event.call_started' })?.ended,
        ).toBe(false);
        const left = { id: 'b1', reason: 'removed' };
        expect(
            readEventCallChange({
                data: { ...data, bot_left: left },
                type: 'event.call_updated',
            })?.botLeft,
        ).toEqual(left);
        expect(readEventCallChange({ data, type: 'event.updated' })).toBeNull();
        expect(
            readEventCallChange({ data: {}, type: 'event.call_started' }),
        ).toBeNull();
        expect(readEventCallChange(undefined)).toBeNull();
    });

    it.concurrent('tells who joins, then chooses', ({ expect }) => {
        const five = ['a', 'b', 'c', 'd', 'e'];
        const six = [...five, 'f'];
        expect(callJoiners(five, null)).toEqual(five);
        expect(callJoiners(six, null)).toEqual([]);
        expect(callJoiners(six, ['f', 'gone'])).toEqual(['f']);
        // The first change says it for everyone.
        expect(chooseJoiner(five, null, 'b', false)).toEqual([
            'a',
            'c',
            'd',
            'e',
        ]);
        expect(chooseJoiner(six, null, 'f', true)).toEqual(['f']);
        // No sixth.
        expect(chooseJoiner(six, five, 'f', true)).toEqual(five);
    });

    it.concurrent('compares occurrences by their time', ({ expect }) => {
        const a = { event: 's1', occurrence: '2026-12-17T09:00:00Z' };
        expect(
            isSameEventCall(a, {
                event: 's1',
                occurrence: '2026-12-17T10:00:00+01:00',
            }),
        ).toBe(true);
        expect(isSameEventCall(a, { event: 's1' })).toBe(false);
        expect(isSameEventCall({ event: 'e' }, { event: 'e' })).toBe(true);
        expect(isSameEventCall({ event: 'e' }, { event: 'f' })).toBe(false);
    });
});
