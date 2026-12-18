import { eventPeekHref } from '@busypeople/lib/calendars/event-peek';

import { describe, expect, it } from 'vitest';

describe('eventPeekHref', () => {
    it('stays on the page, its query kept', () => {
        expect(
            eventPeekHref(
                { pathname: '/docs/d1', search: '?thread=t1' },
                'e1',
                'c1',
            ),
        ).toBe('/docs/d1?thread=t1&event=e1&event_calendar=c1');
    });

    it('drops a calendar asked before when none is given', () => {
        expect(
            eventPeekHref(
                { pathname: '/chats', search: '?event=old&event_calendar=c0' },
                'e2',
            ),
        ).toBe('/chats?event=e2');
    });
});
