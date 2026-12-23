import type { WorkHoursField } from '@busypeople/app/pages/workspace/settings/work-hours-keys';
import {
    isValidSchedule,
    normalizeSchedule,
} from '@busypeople/lib/work-hours/edit';
import type {
    WorkspacesPutWorkHoursInput,
    WorkspacesWorkHoursOutput,
} from '@busypeople/server/client/api';
import { zWorkspacesPutWorkHoursInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/**
 * The working hours' form. The ranges are checked together, whatever is
 * wrong with them (a time left empty too): one error, on the week.
 *
 * @param message - Said when the hours can't be saved.
 */
export function workHoursSchema(message: string) {
    return z.object({
        exempt: zWorkspacesPutWorkHoursInput.shape.exempt,
        schedule: z
            .record(
                z.string(),
                z.array(z.object({ end: z.string(), start: z.string() })),
            )
            .refine(isValidSchedule, { message }),
    });
}

export type WorkHoursValues = z.infer<ReturnType<typeof workHoursSchema>>;

/**
 * The request saving one part of the working hours: the API takes both, so
 * the other one is sent as it is on the server now.
 */
export function toWorkHoursInput(
    field: WorkHoursField,
    values: WorkHoursValues,
    latest: WorkspacesWorkHoursOutput,
): WorkspacesPutWorkHoursInput {
    return field === 'schedule'
        ? {
              exempt: latest.exempt,
              schedule: normalizeSchedule(values.schedule),
          }
        : { exempt: values.exempt, schedule: latest.schedule };
}
