/** What the settings page edits of the working hours, beside its settings. */
export type WorkHoursField = 'exempt' | 'schedule';

/** Their keys in the settings list (`?key=`), apart from the settings'. */
export const WORK_HOURS_KEYS: Record<WorkHoursField, string> = {
    exempt: '@work-hours-exempt',
    schedule: '@work-hours',
};

/** The category of the settings blocking things outside working hours. */
export const WORK_HOURS_CATEGORY = 'workhours';
