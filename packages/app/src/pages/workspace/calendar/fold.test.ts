import { foldCalendars } from '@busypeople/app/pages/workspace/calendar/fold';

import { describe, it } from 'vitest';

const calendars = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => ({ id }));
const ids = (list: { id: string }[]) => list.map((c) => c.id);

describe.concurrent('@busypeople/app/pages/workspace/calendar/fold', () => {
    it.concurrent('shows them all up to the limit', ({ expect }) => {
        const few = calendars.slice(0, 5);
        expect(foldCalendars(few, [])).toEqual({ folded: [], shown: few });
    });

    it.concurrent('folds those opened least lately', ({ expect }) => {
        const { folded, shown } = foldCalendars(calendars, [
            'g',
            'b',
            'f',
            'a',
            'd',
            'c',
        ]);
        // The five opened last, in the list's order.
        expect(ids(shown)).toEqual(['a', 'b', 'd', 'f', 'g']);
        expect(ids(folded)).toEqual(['c', 'e']);
    });

    it.concurrent('keeps the list order when never opened', ({ expect }) => {
        const { folded, shown } = foldCalendars(calendars, ['f']);
        expect(ids(shown)).toEqual(['a', 'b', 'c', 'd', 'f']);
        expect(ids(folded)).toEqual(['e', 'g']);
    });

    it.concurrent('always shows the open calendar', ({ expect }) => {
        const { folded, shown } = foldCalendars(calendars, [], 'g');
        expect(ids(shown)).toEqual(['a', 'b', 'c', 'd', 'e', 'g']);
        expect(ids(folded)).toEqual(['f']);
    });
});
