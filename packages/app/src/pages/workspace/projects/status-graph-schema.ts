import { zStatusesrestStatusBody } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** A status of the graph, as the schema checks it. */
export interface IStatusGraphEntry {
    color: string;
    id: string;
    name: string;
    /** Whether an edge leads to the status (from todo or another status). */
    reachable: boolean;
}

/** Why a status is invalid; `invalid` is a rule of the API (length…). */
export type StatusGraphReason =
    'blank' | 'duplicate' | 'invalid' | 'unreachable';

/** An error of a status: the field, why, and the translated Zod message. */
export interface IStatusGraphIssue {
    field: 'color' | 'name' | 'reachable';
    id: string;
    message: string;
    reason: StatusGraphReason;
}

const statusSchema = z.object({
    color: zStatusesrestStatusBody.shape.color.unwrap(),
    id: z.string(),
    name: zStatusesrestStatusBody.shape.name.superRefine((name, ctx) => {
        if (name.trim() === '') {
            // Reported as a missing value: the error map translates it.
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                params: { reason: 'blank' },
            });
        }
    }),
    reachable: z.boolean().refine((reachable) => reachable, {
        params: { reason: 'unreachable' },
    }),
});

/**
 * The statuses of the graph: the API's rules for each name and color, a
 * name that is not blank and unique (trimmed, ignoring case), and every
 * status reachable.
 */
const statusGraphSchema = z.array(statusSchema).superRefine((statuses, ctx) => {
    const seen = new Set<string>();
    statuses.forEach((status, index) => {
        const key = status.name.trim().toLowerCase();
        if (!key) {
            return;
        }
        if (seen.has(key)) {
            ctx.addIssue({
                code: 'custom',
                input: status.name,
                params: { reason: 'duplicate' },
                path: [index, 'name'],
            });
        }
        seen.add(key);
    });
});

/**
 * The errors of the graph's statuses, in graph order (by status, then
 * name, color and reachability), so the first one is the one to show.
 */
export function statusGraphIssues(
    statuses: IStatusGraphEntry[],
): IStatusGraphIssue[] {
    const result = statusGraphSchema.safeParse(statuses);
    if (result.success) {
        return [];
    }
    const fieldOrder = ['name', 'color', 'reachable'];
    return result.error.issues
        .map((issue) => {
            const [index, field] = issue.path as [
                number,
                IStatusGraphIssue['field'],
            ];
            const params = 'params' in issue ? issue.params : undefined;
            const reason = (params?.reason ?? 'invalid') as StatusGraphReason;
            return {
                field,
                id: statuses[index].id,
                index,
                message: issue.message,
                reason,
            };
        })
        .sort(
            (a, b) =>
                a.index - b.index ||
                fieldOrder.indexOf(a.field) - fieldOrder.indexOf(b.field),
        )
        .map(({ index: _index, ...issue }) => issue);
}
