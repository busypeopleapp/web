import {
    parseSprintLength,
    sprintSettingsErrors,
    sprintSettingsInput,
    sprintSettingsShiftDates,
    sprintSettingsValues,
} from '@busypeople/app/pages/workspace/projects/sprints/form';

import { describe, expect, it } from 'vitest';

// 2026-11-02 is a Monday.
const project = {
    current_sprint: 3,
    sprint_begin_date: '2026-11-02',
    sprint_length_days: 14,
    sprint_start_day: 'monday',
    sprints_enabled: true,
};

const off = { current_sprint: 1, sprints_enabled: false };

describe('sprintSettingsValues', () => {
    it('reads the project', () => {
        expect(sprintSettingsValues(project)).toEqual({
            beginDate: '2026-11-02',
            enabled: true,
            lengthDays: '14',
            startDay: 'monday',
        });
    });

    it('has defaults for a new project', () => {
        expect(sprintSettingsValues()).toEqual({
            beginDate: '',
            enabled: false,
            lengthDays: '14',
            startDay: 'monday',
        });
    });
});

describe('parseSprintLength', () => {
    it.each([
        ['7', 7],
        ['365', 365],
        ['0', null],
        ['366', null],
        ['1.5', null],
        ['', null],
    ])('parses %j as %j', (value, n) => {
        expect(parseSprintLength(value)).toBe(n);
    });
});

describe('sprintSettingsErrors', () => {
    it('has none while off', () => {
        expect(
            sprintSettingsErrors({ ...sprintSettingsValues(), lengthDays: '' }),
        ).toEqual({});
    });

    it('requires a begin date on the start day', () => {
        const values = { ...sprintSettingsValues(project) };
        expect(sprintSettingsErrors({ ...values, beginDate: '' })).toEqual({
            beginDate: 'missing',
        });
        expect(
            sprintSettingsErrors({ ...values, beginDate: '2026-11-03' }),
        ).toEqual({ beginDate: 'weekday' });
        expect(sprintSettingsErrors({ ...values, lengthDays: '0' })).toEqual({
            lengthDays: 'invalid',
        });
        expect(sprintSettingsErrors(values)).toEqual({});
    });
});

describe('sprintSettingsInput', () => {
    it('sends nothing for a new project without sprints', () => {
        expect(sprintSettingsInput(sprintSettingsValues())).toEqual({});
    });

    it('sends every setting when turning sprints on', () => {
        expect(
            sprintSettingsInput(
                {
                    beginDate: '2026-11-02',
                    enabled: true,
                    lengthDays: '7',
                    startDay: 'monday',
                },
                off,
            ),
        ).toEqual({
            sprint_begin_date: '2026-11-02',
            sprint_length_days: 7,
            sprint_start_day: 'monday',
            sprints_enabled: true,
        });
    });

    it('only turns sprints off, keeping the settings', () => {
        expect(
            sprintSettingsInput(
                { ...sprintSettingsValues(project), enabled: false },
                project,
            ),
        ).toEqual({ sprints_enabled: false });
    });

    it('sends only the changed settings', () => {
        expect(
            sprintSettingsInput(sprintSettingsValues(project), project),
        ).toEqual({});
        expect(
            sprintSettingsInput(
                { ...sprintSettingsValues(project), lengthDays: '7' },
                project,
            ),
        ).toEqual({ sprint_length_days: 7 });
    });
});

describe('sprintSettingsShiftDates', () => {
    const values = sprintSettingsValues(project);

    it('warns when the length or begin date changes past sprint 1', () => {
        expect(
            sprintSettingsShiftDates({ ...values, lengthDays: '7' }, project),
        ).toBe(true);
        expect(
            sprintSettingsShiftDates(
                { ...values, beginDate: '2026-11-09' },
                project,
            ),
        ).toBe(true);
    });

    it('does not warn otherwise', () => {
        expect(sprintSettingsShiftDates(values, project)).toBe(false);
        expect(
            sprintSettingsShiftDates(
                { ...values, lengthDays: '7' },
                { ...project, current_sprint: 1 },
            ),
        ).toBe(false);
        expect(
            sprintSettingsShiftDates({ ...values, enabled: false }, project),
        ).toBe(false);
    });
});
