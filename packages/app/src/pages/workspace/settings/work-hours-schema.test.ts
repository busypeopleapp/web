import {
    toWorkHoursInput,
    workHoursSchema,
} from '@busypeople/app/pages/workspace/settings/work-hours-schema';
import { DEFAULT_WORK_HOURS } from '@busypeople/lib/work-hours/schedule';

import { describe, it } from 'vitest';

const ADA = '01a25b43-cd25-71e6-a539-6ee1e96f0b45';
const BOB = '01a25b43-cd25-71e6-a539-6ee1e96f0b46';
const { schedule } = DEFAULT_WORK_HOURS;

describe.concurrent('workspace settings: working hours', () => {
    it.concurrent('says once, on the week, what is wrong', ({ expect }) => {
        const schema = workHoursSchema('Wrong hours');
        expect(schema.safeParse({ exempt: [ADA], schedule }).success).toBe(
            true,
        );
        for (const range of [
            { end: '12:00', start: '' },
            { end: '08:00', start: '12:00' },
        ]) {
            const result = schema.safeParse({
                exempt: [],
                schedule: { ...schedule, monday: [range] },
            });
            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    message: 'Wrong hours',
                    path: ['schedule'],
                }),
            ]);
        }
    });

    it.concurrent('keeps the part not edited as it is now', ({ expect }) => {
        const latest = { ...DEFAULT_WORK_HOURS, exempt: [BOB] };
        const edited = {
            exempt: [ADA],
            schedule: { monday: [{ end: '12:00', start: '09:00' }] },
        };
        const hours = toWorkHoursInput('schedule', edited, latest);
        expect(hours.exempt).toEqual([BOB]);
        expect(hours.schedule.monday).toEqual(edited.schedule.monday);
        expect(hours.schedule.sunday).toEqual([]);
        expect(toWorkHoursInput('exempt', edited, latest)).toEqual({
            exempt: [ADA],
            schedule,
        });
    });
});
