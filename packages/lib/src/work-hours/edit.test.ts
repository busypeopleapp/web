import {
    copyToWorkedDays,
    endFromField,
    endToField,
    faultyRanges,
    isDefaultSchedule,
    isValidSchedule,
    nextRange,
    normalizeSchedule,
} from '@busypeople/lib/work-hours/edit';
import { DEFAULT_WORK_HOURS } from '@busypeople/lib/work-hours/schedule';

import { describe, it } from 'vitest';

const r = (start: string, end: string) => ({ end, start });

describe.concurrent('@busypeople/lib/work-hours/edit', () => {
    it.concurrent('reads midnight as the end of the day', ({ expect }) => {
        expect(endFromField('00:00')).toBe('24:00');
        expect(endFromField('18:30')).toBe('18:30');
        expect(endToField('24:00')).toBe('00:00');
        expect(endToField('18:30')).toBe('18:30');
    });

    describe.concurrent('faultyRanges()', () => {
        it.concurrent('takes ranges apart or touching', ({ expect }) => {
            expect(
                faultyRanges([
                    r('14:00', '24:00'),
                    r('08:00', '12:00'),
                    r('12:00', '14:00'),
                ]).size,
            ).toBe(0);
        });

        it.concurrent('finds the empty and the reversed ones', ({ expect }) => {
            expect([
                ...faultyRanges([
                    r('', '12:00'),
                    r('13:00', ''),
                    r('15:00', '15:00'),
                    r('20:00', '18:00'),
                    r('21:00', '22:00'),
                ]),
            ]).toEqual([0, 1, 2, 3]);
        });

        it.concurrent(
            'finds the ones starting before an earlier one ends',
            ({ expect }) => {
                expect([
                    ...faultyRanges([
                        r('11:00', '12:00'),
                        r('08:00', '18:00'),
                        r('17:00', '19:00'),
                    ]),
                ]).toEqual([0, 2]);
            },
        );
    });

    it.concurrent('checks each day, and how many ranges', ({ expect }) => {
        expect(isValidSchedule(DEFAULT_WORK_HOURS.schedule)).toBe(true);
        expect(isValidSchedule({})).toBe(true);
        expect(isValidSchedule({ sunday: [r('10:00', '09:00')] })).toBe(false);
        const hourly = Array.from({ length: 7 }, (_, i) =>
            r(`0${i}:00`, `0${i}:30`),
        );
        expect(isValidSchedule({ monday: hourly.slice(1) })).toBe(true);
        expect(isValidSchedule({ monday: hourly })).toBe(false);
    });

    it.concurrent('gives every day, its ranges in order', ({ expect }) => {
        const schedule = normalizeSchedule({
            monday: [r('14:00', '18:00'), r('08:00', '12:00')],
        });
        expect(Object.keys(schedule)).toHaveLength(7);
        expect(schedule.monday).toEqual([
            r('08:00', '12:00'),
            r('14:00', '18:00'),
        ]);
        expect(schedule.sunday).toEqual([]);
    });

    it.concurrent('knows the default hours', ({ expect }) => {
        const { schedule } = DEFAULT_WORK_HOURS;
        expect(isDefaultSchedule(schedule)).toBe(true);
        expect(
            isDefaultSchedule({ ...schedule, saturday: [r('09:00', '12:00')] }),
        ).toBe(false);
    });

    describe.concurrent('nextRange()', () => {
        it.concurrent('starts after the last one', ({ expect }) => {
            expect(nextRange([])).toEqual(r('08:00', '20:00'));
            expect(nextRange([r('08:00', '12:00')])).toEqual(
                r('13:00', '15:00'),
            );
        });

        it.concurrent('fits before midnight, or not at all', ({ expect }) => {
            expect(nextRange([r('08:00', '22:30')])).toEqual(
                r('23:00', '24:00'),
            );
            expect(nextRange([r('08:00', '23:30')])).toBeNull();
            expect(nextRange([r('08:00', '24:00')])).toBeNull();
        });

        it.concurrent('stops at the most of a day', ({ expect }) => {
            expect(
                nextRange(Array.from({ length: 6 }, () => r('01:00', '02:00'))),
            ).toBeNull();
        });
    });

    it.concurrent('copies to the worked days only', ({ expect }) => {
        const schedule = copyToWorkedDays(
            {
                ...DEFAULT_WORK_HOURS.schedule,
                monday: [r('09:00', '12:00'), r('13:00', '18:00')],
            },
            'monday',
        );
        expect(schedule.friday).toEqual([
            r('09:00', '12:00'),
            r('13:00', '18:00'),
        ]);
        expect(schedule.saturday).toEqual([]);
    });
});
