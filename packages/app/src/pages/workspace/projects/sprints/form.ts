import {
    parseDay,
    WEEKDAYS,
    type Weekday,
    weekdayOf,
} from '@busypeople/lib/time/sprints';
import type { ProjectsProjectOutput } from '@busypeople/server/client/api';

/** Sprint length bounds the server accepts, in days. */
export const SPRINT_LENGTH_MIN = 1;
export const SPRINT_LENGTH_MAX = 365;
/** Length offered when sprints are first turned on. */
const DEFAULT_LENGTH = 14;

/** Sprint settings, as in the project forms. */
export interface ISprintSettingsValues {
    /** First day of sprint 1, `YYYY-MM-DD`, or '' when not picked yet. */
    beginDate: string;
    enabled: boolean;
    /** Length in days, as typed. */
    lengthDays: string;
    startDay: Weekday;
}

/** Sprint fields of a project create or update body. */
export interface ISprintSettingsInput {
    sprint_begin_date?: string;
    sprint_length_days?: number;
    sprint_start_day?: Weekday;
    sprints_enabled?: boolean;
}

/** What is wrong with the settings, by field. */
export interface ISprintSettingsErrors {
    beginDate?: 'missing' | 'weekday';
    lengthDays?: 'invalid';
}

type ProjectSprintFields = Pick<
    ProjectsProjectOutput,
    | 'current_sprint'
    | 'sprint_begin_date'
    | 'sprint_length_days'
    | 'sprint_start_day'
    | 'sprints_enabled'
>;

/** The form values of a project, or the defaults for a new one. */
export function sprintSettingsValues(
    project?: ProjectSprintFields,
): ISprintSettingsValues {
    const startDay = project?.sprint_start_day as Weekday | undefined;
    return {
        beginDate: project?.sprint_begin_date ?? '',
        enabled: project?.sprints_enabled ?? false,
        lengthDays: String(project?.sprint_length_days ?? DEFAULT_LENGTH),
        startDay: startDay && WEEKDAYS.includes(startDay) ? startDay : 'monday',
    };
}

/** The length as a number, or null when it is not a valid length. */
export function parseSprintLength(value: string): number | null {
    if (!/^\d+$/.test(value.trim())) return null;
    const n = Number(value);
    return n >= SPRINT_LENGTH_MIN && n <= SPRINT_LENGTH_MAX ? n : null;
}

/** Errors of the settings; none while sprints are off. */
export function sprintSettingsErrors(
    values: ISprintSettingsValues,
): ISprintSettingsErrors {
    if (!values.enabled) return {};
    const errors: ISprintSettingsErrors = {};
    if (parseSprintLength(values.lengthDays) === null) {
        errors.lengthDays = 'invalid';
    }
    if (!values.beginDate) {
        errors.beginDate = 'missing';
    } else if (weekdayOf(parseDay(values.beginDate)) !== values.startDay) {
        errors.beginDate = 'weekday';
    }
    return errors;
}

/**
 * The sprint fields of a project create or update body, for valid values:
 * nothing while off (or, for an existing project, `sprints_enabled: false`
 * when it was on), else the changed settings. Empty when nothing changed.
 */
export function sprintSettingsInput(
    values: ISprintSettingsValues,
    project?: ProjectSprintFields,
): ISprintSettingsInput {
    if (!values.enabled) {
        return project?.sprints_enabled ? { sprints_enabled: false } : {};
    }
    const input: ISprintSettingsInput = {};
    if (!project?.sprints_enabled) {
        input.sprints_enabled = true;
    }
    if (values.startDay !== project?.sprint_start_day) {
        input.sprint_start_day = values.startDay;
    }
    const length = parseSprintLength(values.lengthDays);
    if (length !== null && length !== project?.sprint_length_days) {
        input.sprint_length_days = length;
    }
    if (values.beginDate !== project?.sprint_begin_date) {
        input.sprint_begin_date = values.beginDate;
    }
    return input;
}

/**
 * Saving moves the dates of sprints already started: sprints are on, past
 * sprint 1, and the length or begin date changes.
 */
export function sprintSettingsShiftDates(
    values: ISprintSettingsValues,
    project: ProjectSprintFields,
): boolean {
    if (!values.enabled || project.current_sprint <= 1) return false;
    const input = sprintSettingsInput(values, project);
    return (
        input.sprint_length_days !== undefined ||
        input.sprint_begin_date !== undefined
    );
}
