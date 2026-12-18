import {
    canExport,
    webcalURL,
} from '@busypeople/app/pages/workspace/calendar/feed';
import type { CalendarsCalendarOutput as Calendar } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/app/pages/workspace/calendar/feed', () => {
    it.concurrent('exports own and fully shared calendars', ({ expect }) => {
        const calendar = (
            kind: Calendar['kind'],
            owner: string,
            access: Calendar['access'] = 'full',
        ) => ({ access, kind, owner });
        expect(canExport(calendar('personal', 'me'), 'me')).toBe(true);
        expect(canExport(calendar('personal', 'ann'), 'me')).toBe(false);
        expect(canExport(calendar('personal', 'me'), undefined)).toBe(false);
        expect(canExport(calendar('shared', 'ann'), 'me')).toBe(true);
        expect(canExport(calendar('shared', 'ann', 'busy'), 'me')).toBe(false);
    });

    it.concurrent('opens feeds as webcal links', ({ expect }) => {
        expect(webcalURL('https://api.example.com/calendars/feeds/t')).toBe(
            'webcal://api.example.com/calendars/feeds/t',
        );
        expect(webcalURL('http://localhost/feeds/t')).toBe(
            'webcal://localhost/feeds/t',
        );
        expect(webcalURL('HTTPS://x/y')).toBe('webcal://x/y');
    });
});
