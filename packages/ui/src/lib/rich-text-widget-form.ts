import {
    isProjectWidget,
    MAX_TASK_LIST_LIMIT,
    TASK_COLUMNS,
    TASK_GROUPS,
    TASK_ORDERS,
    WIDGET_KINDS,
    type WidgetKind,
} from '@busypeople/lib/documents/widgets';

import * as z from 'zod';

/** A widget's attributes: its kind, what it shows, and its settings. */
export interface IWidgetAttributes {
    config: Record<string, unknown>;
    kind: WidgetKind;
    target: string;
}

/**
 * The widget dialog's fields: the kind, what it shows (a project or a
 * task, by id), and its settings.
 */
export function widgetFormSchema() {
    return z
        .object({
            by: z.enum(['tasks', 'milestones']),
            columns: z.array(z.enum(TASK_COLUMNS)),
            completed: z.enum(['hide', 'show', 'only']),
            groupBy: z.enum(TASK_GROUPS),
            kind: z.enum(WIDGET_KINDS),
            limit: z.number().int().min(1).max(MAX_TASK_LIST_LIMIT),
            order: z.enum(TASK_ORDERS),
            orderDesc: z.boolean(),
            project: z.string(),
            task: z.string(),
        })
        .superRefine((values, ctx) => {
            // What it shows: picked, reported as missing otherwise.
            const field = isProjectWidget(values.kind) ? 'project' : 'task';
            if (values[field] === '') {
                ctx.addIssue({
                    code: 'invalid_type',
                    expected: 'string',
                    input: undefined,
                    path: [field],
                });
            }
        });
}
export type WidgetFormValues = z.infer<ReturnType<typeof widgetFormSchema>>;
