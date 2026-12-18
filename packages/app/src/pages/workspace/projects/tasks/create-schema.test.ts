import {
    taskCreateFormSchema,
    taskCreateFormValues,
    toDueDateInput,
    toTaskPostInput,
} from '@busypeople/app/pages/workspace/projects/tasks/create-schema';
import { DateTime } from '@busypeople/lib/time/types';
import type { WorkspacesWorkspaceMemberOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const MILESTONE = '0b5f8e8c-3c1e-4c55-9a7a-1f6f6f2c1a01';
const USER = '6a1c5d2e-7b3f-4e8a-9c0d-2e4f6a8b0c12';
const LABEL = '1f2e3d4c-5b6a-4978-8a6b-5c4d3e2f1a0b';

const member = {
    user_id: USER,
} as WorkspacesWorkspaceMemberOutput;

const enabled = { milestonesEnabled: true, sprintsEnabled: true };

describe.concurrent(
    '@busypeople/app/pages/workspace/projects/tasks/create-schema',
    () => {
        it.concurrent('starts a new task in the given sprint', ({ expect }) => {
            expect(taskCreateFormValues(3)).toEqual({
                assignee: null,
                description: null,
                dueDate: null,
                labels: [],
                milestone: null,
                name: '',
                sprint: 3,
            });
        });

        it.concurrent('requires a name that is not blank', ({ expect }) => {
            const values = taskCreateFormValues(null);
            for (const name of ['', '   ']) {
                const result = taskCreateFormSchema.safeParse({
                    ...values,
                    name,
                });
                expect(result.success).toBe(false);
                expect(result.error?.issues[0]?.path).toEqual(['name']);
            }
        });

        it.concurrent('applies the API rules', ({ expect }) => {
            const values = { ...taskCreateFormValues(null), name: 'Task' };
            expect(taskCreateFormSchema.safeParse(values).success).toBe(true);
            expect(
                taskCreateFormSchema.safeParse({
                    ...values,
                    name: 'a'.repeat(257),
                }).success,
            ).toBe(false);
            expect(
                taskCreateFormSchema.safeParse({
                    ...values,
                    milestone: 'not-a-uuid',
                }).success,
            ).toBe(false);
            expect(
                taskCreateFormSchema.safeParse({ ...values, sprint: 1.5 })
                    .success,
            ).toBe(false);
            // At most 50 labels (value ids, or category::value).
            expect(
                taskCreateFormSchema.safeParse({
                    ...values,
                    labels: Array.from({ length: 51 }, () => LABEL),
                }).success,
            ).toBe(false);
            expect(
                taskCreateFormSchema.safeParse({
                    ...values,
                    labels: ['priority::high', LABEL],
                }).success,
            ).toBe(true);
            expect(
                taskCreateFormSchema.safeParse({
                    ...values,
                    dueDate: '2026-12-01',
                }).success,
            ).toBe(false);
        });

        it.concurrent(
            'converts the due date to an ISO timestamp',
            ({ expect }) => {
                const dueDate = DateTime.fromISO('2026-12-01T00:00:00', {
                    zone: 'Europe/Paris',
                });
                expect(toDueDateInput(dueDate)).toBe(
                    '2026-12-01T00:00:00.000+01:00',
                );
                expect(toDueDateInput(null)).toBeUndefined();
                expect(toDueDateInput(DateTime.invalid('bad'))).toBeUndefined();
            },
        );

        it.concurrent('sends only the name of an empty task', ({ expect }) => {
            const values = { ...taskCreateFormValues(null), name: 'Task' };
            expect(toTaskPostInput(values, enabled)).toEqual({ name: 'Task' });
        });

        it.concurrent('builds the create request', ({ expect }) => {
            const values = {
                ...taskCreateFormValues(2),
                assignee: member,
                dueDate: DateTime.fromISO('2026-12-01T00:00:00Z', {
                    zone: 'utc',
                }),
                labels: [LABEL],
                milestone: MILESTONE,
                name: 'Task',
            };
            const description = {
                content: [
                    {
                        content: [{ text: 'Do it', type: 'text' }],
                        type: 'paragraph',
                    },
                ],
                type: 'doc',
            };
            expect(
                toTaskPostInput({ ...values, description }, enabled),
            ).toEqual({
                assignee: USER,
                description,
                due_date: '2026-12-01T00:00:00.000Z',
                labels: [LABEL],
                milestone: MILESTONE,
                name: 'Task',
                sprint: 2,
            });
        });

        it.concurrent(
            'leaves out the milestone and sprint when the project does not use them',
            ({ expect }) => {
                const values = {
                    ...taskCreateFormValues(2),
                    milestone: MILESTONE,
                    name: 'Task',
                };
                expect(
                    toTaskPostInput(values, {
                        milestonesEnabled: false,
                        sprintsEnabled: false,
                    }),
                ).toEqual({ name: 'Task' });
            },
        );

        it.concurrent('sends sprint 0', ({ expect }) => {
            const values = { ...taskCreateFormValues(0), name: 'Task' };
            expect(toTaskPostInput(values, enabled).sprint).toBe(0);
        });
    },
);
