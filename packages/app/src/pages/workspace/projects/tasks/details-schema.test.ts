import {
    taskFieldError,
    taskFieldsSchema,
} from '@busypeople/app/pages/workspace/projects/tasks/details-schema';
import { DateTime } from '@busypeople/lib/time/types';

import { describe, it } from 'vitest';

const MILESTONE = '0b5f8e8c-3c1e-4c55-9a7a-1f6f6f2c1a01';
const USER = '6a1c5d2e-7b3f-4e8a-9c0d-2e4f6a8b0c12';
const DUE = '2026-11-24T00:00:00.000Z';
const LABEL = '1f2e3d4c-5b6a-4978-8a6b-5c4d3e2f1a0b';

describe.concurrent(
    '@busypeople/app/pages/workspace/projects/tasks/details-schema',
    () => {
        it.concurrent('requires a name that is not blank', ({ expect }) => {
            for (const name of ['', '   ']) {
                const result = taskFieldsSchema.shape.name.safeParse(name);
                expect(result.success).toBe(false);
                expect(result.error?.issues[0]?.code).toBe('invalid_type');
                expect(taskFieldError('name', name)).toBeDefined();
            }
        });

        it.concurrent('validates one field at a time', ({ expect }) => {
            expect(taskFieldError('name', 'Task')).toBeUndefined();
            expect(taskFieldError('name', 'a'.repeat(257))).toBeDefined();
            expect(taskFieldError('assignee', USER)).toBeUndefined();
            expect(taskFieldError('assignee', null)).toBeUndefined();
            expect(taskFieldError('assignee', 'nobody')).toBeDefined();
            expect(taskFieldError('milestone', MILESTONE)).toBeUndefined();
            expect(taskFieldError('milestone', null)).toBeUndefined();
            expect(taskFieldError('milestone', 'nope')).toBeDefined();
            expect(taskFieldError('sprint', 2)).toBeUndefined();
            expect(taskFieldError('sprint', null)).toBeUndefined();
            expect(taskFieldError('sprint', 2.5)).toBeDefined();
            expect(taskFieldError('labels', [LABEL])).toBeUndefined();
            expect(taskFieldError('labels', [])).toBeUndefined();
            expect(
                taskFieldError(
                    'labels',
                    Array.from({ length: 51 }, () => LABEL),
                ),
            ).toBeDefined();
            expect(
                taskFieldError('dueDate', DateTime.fromISO(DUE)),
            ).toBeUndefined();
            expect(taskFieldError('dueDate', null)).toBeUndefined();
            expect(
                taskFieldError('dueDate', DUE as unknown as DateTime),
            ).toBeDefined();
        });
    },
);
