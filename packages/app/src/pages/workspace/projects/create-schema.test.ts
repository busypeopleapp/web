import {
    addProjectCreateMember,
    NO_GROUP,
    projectCreateConflicts,
    projectCreateFormValues,
    projectCreateSchema,
    toProjectPostInput,
} from '@busypeople/app/pages/workspace/projects/create-schema';
import type { ProjectCreateMember } from '@busypeople/app/pages/workspace/projects/create-schema';

import { describe, it } from 'vitest';

const ALICE: ProjectCreateMember = {
    email: 'alice@example.com',
    is_admin: false,
    since: '2026-01-01T00:00:00Z',
    user_id: '0d4b8a43-7a51-4b8e-9d0c-1f0e6a1f2b3c',
};
const BOB: ProjectCreateMember = {
    email: 'bob@example.com',
    is_admin: false,
    since: '2026-01-01T00:00:00Z',
    user_id: '5e2f1c9a-3b7d-4c8e-a1f0-9b8c7d6e5f4a',
};

const GROUP = '01936f4e-2b1a-7c3d-9e8f-0a1b2c3d4e5f';

describe.concurrent(
    '@busypeople/app/pages/workspace/projects/create-schema',
    () => {
        it.concurrent('starts a new project empty', ({ expect }) => {
            const values = projectCreateFormValues();
            expect(values.name).toBe('');
            expect(values.private).toBe(false);
            expect(values.milestones_enabled).toBe(false);
            expect(values.sprints.enabled).toBe(false);
            expect(values.admins).toEqual([]);
            expect(values.members).toEqual([]);
            expect(values.group).toBe(NO_GROUP);
        });

        it.concurrent('starts in the group given', ({ expect }) => {
            expect(projectCreateFormValues(GROUP).group).toBe(GROUP);
        });

        it.concurrent('requires a name', ({ expect }) => {
            const result = projectCreateSchema.safeParse({
                ...projectCreateFormValues(),
                name: '  ',
            });
            expect(result.success).toBe(false);
            expect(result.error?.issues[0]?.path).toEqual(['name']);
        });

        it.concurrent('applies the API rules', ({ expect }) => {
            const values = { ...projectCreateFormValues(), name: 'P' };
            expect(projectCreateSchema.safeParse(values).success).toBe(true);
            expect(
                projectCreateSchema.safeParse({
                    ...values,
                    name: 'a'.repeat(129),
                }).success,
            ).toBe(false);
            expect(
                projectCreateSchema.safeParse({
                    ...values,
                    lucide_icon: 'a'.repeat(129),
                }).success,
            ).toBe(false);
        });

        it.concurrent('checks the sprint settings when on', ({ expect }) => {
            const values = { ...projectCreateFormValues(), name: 'P' };
            const sprints = { ...values.sprints, enabled: true };
            const missing = projectCreateSchema.safeParse({
                ...values,
                sprints,
            });
            expect(missing.success).toBe(false);
            expect(missing.error?.issues[0]?.path).toEqual([
                'sprints',
                'beginDate',
            ]);
            const valid = {
                ...sprints,
                beginDate: '2026-11-23',
                startDay: 'monday' as const,
            };
            expect(
                projectCreateSchema.safeParse({ ...values, sprints: valid })
                    .success,
            ).toBe(true);
            expect(
                projectCreateSchema.safeParse({
                    ...values,
                    sprints: { ...valid, beginDate: '2026-11-24' },
                }).success,
            ).toBe(false);
            expect(
                projectCreateSchema.safeParse({
                    ...values,
                    sprints: { ...valid, lengthDays: '0' },
                }).success,
            ).toBe(false);
        });

        it.concurrent('detects a user both admin and member', ({ expect }) => {
            const values = {
                ...projectCreateFormValues(),
                admins: [ALICE],
                members: [ALICE, BOB],
                name: 'P',
            };
            expect(projectCreateConflicts(values)).toEqual([ALICE]);
            expect(projectCreateConflicts({ ...values, admins: [] })).toEqual(
                [],
            );
            // The page blocks the submit and shows the alert: the schema
            // doesn't, or the Members field would show a generic error.
            expect(projectCreateSchema.safeParse(values).success).toBe(true);
        });

        it.concurrent('adds a user once', ({ expect }) => {
            const users = addProjectCreateMember([ALICE], BOB);
            expect(users).toEqual([ALICE, BOB]);
            expect(addProjectCreateMember(users, ALICE)).toBe(users);
        });

        it.concurrent('builds the create request', ({ expect }) => {
            const values = { ...projectCreateFormValues(), name: 'P' };
            expect(toProjectPostInput(values)).toEqual({ name: 'P' });
            expect(
                toProjectPostInput({
                    ...values,
                    admins: [ALICE],
                    group: GROUP,
                    lucide_icon: ' rocket ',
                    members: [BOB],
                    milestones_enabled: true,
                    private: true,
                    sprints: {
                        beginDate: '2026-11-23',
                        enabled: true,
                        lengthDays: '7',
                        startDay: 'monday',
                    },
                }),
            ).toEqual({
                admins: [ALICE.user_id],
                group: GROUP,
                lucide_icon: 'rocket',
                members: [BOB.user_id],
                milestones_enabled: true,
                name: 'P',
                private: true,
                sprint_begin_date: '2026-11-23',
                sprint_length_days: 7,
                sprint_start_day: 'monday',
                sprints_enabled: true,
            });
        });
    },
);
