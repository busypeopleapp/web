import {
    onOutsideWorkHours,
    reportOutsideWorkHours,
    restrictionOfURL,
} from '@busypeople/lib/work-hours/refusals';

import { describe, it, vi } from 'vitest';

const refusal = (url: string) => ({
    config: { url },
    response: {
        data: { message: 'Outside working hours', type: 'OutsideWorkHours' },
        status: 403,
    },
});

describe('@busypeople/lib/work-hours/refusals', () => {
    it('reads the restriction from the URL', ({ expect }) => {
        expect(restrictionOfURL('https://api/chats/1/calls')).toBe('calls');
        expect(restrictionOfURL('https://api/chats/1/calls/2/join')).toBe(
            'calls',
        );
        expect(restrictionOfURL('https://api/chats/1/messages?x=1')).toBe(
            'chat',
        );
        expect(restrictionOfURL('https://api/calendars/1/events')).toBe(
            'calendar',
        );
        expect(restrictionOfURL('https://api/projects/1')).toBeNull();
        expect(restrictionOfURL(undefined)).toBeNull();
    });

    it('tells listeners about refusals only', async ({ expect }) => {
        const listener = vi.fn();
        const stop = onOutsideWorkHours(listener);

        await expect(
            reportOutsideWorkHours(refusal('https://api/chats/1/messages')),
        ).rejects.toBeDefined();
        expect(listener).toHaveBeenCalledWith('chat');

        const forbidden = refusal('https://api/chats/1');
        forbidden.response.data.type = 'Forbidden';
        await expect(reportOutsideWorkHours(forbidden)).rejects.toBe(forbidden);
        expect(listener).toHaveBeenCalledTimes(1);

        stop();
        await expect(
            reportOutsideWorkHours(refusal('https://api/chats/1')),
        ).rejects.toBeDefined();
        expect(listener).toHaveBeenCalledTimes(1);
    });
});
