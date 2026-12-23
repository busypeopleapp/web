import {
    isProjectAdminDirty,
    isTaskStatusDirty,
    isTaskStatusUnreachable,
    projectAdminFormValues,
    projectAdminSchema,
    taskStatusFormValues,
    taskStatusSchema,
    toggleTaskStatusId,
    toProjectPatchInput,
    toTaskStatusPatchInput,
    toTaskStatusPostInput,
} from '@busypeople/app/pages/workspace/projects/admin-schema';
import type {
    ProjectsProjectOutput,
    StatusesrestTaskStatusOutput,
} from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const OTHER_ID = '5e2f1c9a-3b7d-4c8e-a1f0-9b8c7d6e5f4a';

const PROJECT = {
    current_sprint: 0,
    description: 'About',
    id: '0d4b8a43-7a51-4b8e-9d0c-1f0e6a1f2b3c',
    lucide_icon: 'rocket',
    milestones_enabled: false,
    name: 'Project',
    private: false,
    slug: 'project',
    sprint_begin_date: undefined,
    sprint_length_days: undefined,
    sprint_start_day: undefined,
    sprints_enabled: false,
} as unknown as ProjectsProjectOutput;

const STATUS = {
    after_statuses: [OTHER_ID],
    color: '#ff0000',
    completes: false,
    from_todo: false,
    id: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d',
    name: 'Doing',
} as unknown as StatusesrestTaskStatusOutput;

describe.concurrent(
    '@busypeople/app/pages/workspace/projects/admin-schema',
    () => {
        it.concurrent('fills the form from the project', ({ expect }) => {
            const values = projectAdminFormValues({
                ...PROJECT,
                description: undefined,
                lucide_icon: undefined,
            });
            expect(values.name).toBe('Project');
            expect(values.description).toBe('');
            expect(values.lucide_icon).toBe('');
            expect(values.sprints.enabled).toBe(false);
            expect(isProjectAdminDirty(values, PROJECT)).toBe(true);
            expect(
                isProjectAdminDirty(projectAdminFormValues(PROJECT), PROJECT),
            ).toBe(false);
        });

        it.concurrent('requires a project name', ({ expect }) => {
            const result = projectAdminSchema.safeParse({
                ...projectAdminFormValues(PROJECT),
                name: '  ',
            });
            expect(result.success).toBe(false);
            expect(result.error?.issues[0]?.path).toEqual(['name']);
        });

        it.concurrent('applies the API rules', ({ expect }) => {
            const values = projectAdminFormValues(PROJECT);
            expect(projectAdminSchema.safeParse(values).success).toBe(true);
            expect(
                projectAdminSchema.safeParse({
                    ...values,
                    name: 'a'.repeat(129),
                }).success,
            ).toBe(false);
            expect(
                projectAdminSchema.safeParse({
                    ...values,
                    description: 'a'.repeat(1025),
                }).success,
            ).toBe(false);
        });

        it.concurrent('checks the slug', ({ expect }) => {
            const values = projectAdminFormValues(PROJECT);
            expect(values.slug).toBe('project');
            expect(
                isProjectAdminDirty({ ...values, slug: 'p-2' }, PROJECT),
            ).toBe(true);
            for (const slug of ['p-2', 'a', 'web-app-3']) {
                expect(
                    projectAdminSchema.safeParse({ ...values, slug }).success,
                    slug,
                ).toBe(true);
            }
            for (const slug of ['P', '-a', 'a-', 'a--b', 'a b', 'é']) {
                expect(
                    projectAdminSchema.safeParse({ ...values, slug }).error
                        ?.issues[0]?.path,
                    slug,
                ).toEqual(['slug']);
            }
            const blank = projectAdminSchema.safeParse({ ...values, slug: '' });
            expect(blank.error?.issues).toHaveLength(1);
            expect(blank.error?.issues[0]?.code).toBe('invalid_type');
        });

        it.concurrent('checks the sprint settings', ({ expect }) => {
            const values = projectAdminFormValues(PROJECT);
            const result = projectAdminSchema.safeParse({
                ...values,
                sprints: { ...values.sprints, enabled: true, lengthDays: '0' },
            });
            expect(result.success).toBe(false);
            expect(result.error?.issues.map((i) => i.path)).toEqual([
                ['sprints', 'lengthDays'],
                ['sprints', 'beginDate'],
            ]);
        });

        it.concurrent('builds the update request', ({ expect }) => {
            expect(
                toProjectPatchInput(
                    {
                        ...projectAdminFormValues(PROJECT),
                        description: '  ',
                        lucide_icon: ' star ',
                        private: true,
                    },
                    PROJECT,
                ),
            ).toEqual({
                description: null,
                lucide_icon: 'star',
                milestones_enabled: false,
                name: 'Project',
                private: true,
            });
            expect(
                toProjectPatchInput(
                    { ...projectAdminFormValues(PROJECT), slug: 'web-app' },
                    PROJECT,
                ).slug,
            ).toBe('web-app');
        });

        it.concurrent('validates a task status', ({ expect }) => {
            const values = taskStatusFormValues();
            expect(values.from_todo).toBe(true);
            expect(values.completes).toBe(false);
            expect(
                taskStatusSchema.safeParse({ ...values, name: 'Todo' }).success,
            ).toBe(true);
            expect(
                taskStatusSchema.safeParse({ ...values, name: ' ' }).error
                    ?.issues[0]?.path,
            ).toEqual(['name']);
            expect(
                taskStatusSchema.safeParse({
                    ...values,
                    name: 'a'.repeat(65),
                }).success,
            ).toBe(false);
            expect(
                taskStatusSchema.safeParse({
                    ...values,
                    from_todo: false,
                    name: 'Todo',
                }).error?.issues[0]?.path,
            ).toEqual(['after_statuses']);
        });

        it.concurrent('tracks the status reachability', ({ expect }) => {
            expect(
                isTaskStatusUnreachable({
                    after_statuses: [],
                    from_todo: false,
                }),
            ).toBe(true);
            expect(
                isTaskStatusUnreachable({
                    after_statuses: [],
                    from_todo: true,
                }),
            ).toBe(false);
            expect(toggleTaskStatusId([], OTHER_ID)).toEqual([OTHER_ID]);
            expect(toggleTaskStatusId([OTHER_ID], OTHER_ID)).toEqual([]);
        });

        it.concurrent('compares a status with its form', ({ expect }) => {
            const values = taskStatusFormValues(STATUS);
            expect(isTaskStatusDirty(values, STATUS)).toBe(false);
            expect(isTaskStatusDirty({ ...values, color: '' }, STATUS)).toBe(
                true,
            );
            expect(
                isTaskStatusDirty({ ...values, after_statuses: [] }, STATUS),
            ).toBe(true);
            expect(
                isTaskStatusDirty({ ...values, completes: true }, STATUS),
            ).toBe(true);
        });

        it.concurrent('builds the status requests', ({ expect }) => {
            const values = {
                ...taskStatusFormValues(STATUS),
                color: '',
                completes: true,
            };
            expect(toTaskStatusPatchInput(values)).toEqual({
                after_statuses: [OTHER_ID],
                color: null,
                completes: true,
                from_todo: false,
                name: 'Doing',
            });
            expect(toTaskStatusPostInput(values)).toEqual({
                after_statuses: [OTHER_ID],
                color: undefined,
                completes: true,
                from_todo: false,
                name: 'Doing',
            });
        });
    },
);
