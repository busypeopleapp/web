import type { Milestone } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { isPastDue } from '@busypeople/lib/time/due';
import { DateTime } from '@busypeople/lib/time/types';
import type {
    ProjectsPatchMilestoneInput,
    ProjectsPostMilestoneInput,
} from '@busypeople/server/client/api';

/** Longest milestone name the server accepts. */
export const MILESTONE_NAME_MAX_LENGTH = 128;

/** Editable fields of a milestone, as in its forms. */
export interface IMilestoneValues {
    /** Due date as an ISO timestamp, or null when there is none. */
    dueDate: string | null;
    name: string;
}

/** Body of `POST /projects/{id}/milestones`, without the description. */
export function milestonePostInput(
    values: IMilestoneValues,
): ProjectsPostMilestoneInput {
    const input: ProjectsPostMilestoneInput = { name: values.name.trim() };
    if (values.dueDate) {
        input.due_date = values.dueDate;
    }
    return input;
}

/**
 * Body of `PATCH /projects/{id}/milestones/{milestone_id}`: only the changed
 * fields; `due_date: null` removes the due date. Null when nothing changed.
 */
export function milestonePatchInput(
    milestone: Pick<Milestone, 'due_date' | 'name'>,
    values: IMilestoneValues,
): ProjectsPatchMilestoneInput | null {
    const input: ProjectsPatchMilestoneInput = {};
    const name = values.name.trim();
    if (name !== milestone.name) {
        input.name = name;
    }
    if (values.dueDate !== (milestone.due_date ?? null)) {
        input.due_date = values.dueDate;
    }
    return Object.keys(input).length ? input : null;
}

/** Whether an open milestone is past its due day (once that day is over). */
export function isOverdue(
    milestone: Pick<Milestone, 'completed_at' | 'due_date'>,
    now: DateTime = DateTime.now(),
): boolean {
    return !milestone.completed_at && isPastDue(milestone.due_date, now);
}
