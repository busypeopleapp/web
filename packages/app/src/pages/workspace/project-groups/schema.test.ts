import {
    groupCreateFormValues,
    groupCreateSchema,
    groupSettingsFormValues,
    groupSettingsSchema,
    toGroupPatchInput,
    toGroupPostInput,
} from '@busypeople/app/pages/workspace/project-groups/schema';
import type { ProjectgroupsProjectGroupOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const GROUP = {
    admins_count: 1,
    can_manage: true,
    created_at: '2026-12-13T10:00:00Z',
    description: 'Client work',
    id: '0d4b8a43-7a51-4b8e-9d0c-1f0e6a1f2b3c',
    lucide_icon: 'briefcase',
    members_count: 3,
    my_role: 'admin',
    name: 'Clients',
    private: false,
    projects_count: 2,
    slug: 'clients',
    updated_at: '2026-12-13T10:00:00Z',
    workspace: '5e2f1c9a-3b7d-4c8e-a1f0-9b8c7d6e5f4a',
} as ProjectgroupsProjectGroupOutput;

describe.concurrent(
    '@busypeople/app/pages/workspace/project-groups/schema',
    () => {
        it.concurrent('requires a group name', ({ expect }) => {
            const blank = groupCreateSchema.safeParse({
                ...groupCreateFormValues(),
                name: '  ',
            });
            expect(blank.error?.issues.map((i) => i.path)).toEqual([['name']]);
            expect(
                groupCreateSchema.safeParse({
                    ...groupCreateFormValues(),
                    name: 'a'.repeat(129),
                }).success,
            ).toBe(false);
        });

        it.concurrent('builds the create request', ({ expect }) => {
            expect(
                toGroupPostInput({
                    ...groupCreateFormValues(),
                    name: ' Clients ',
                }),
            ).toEqual({ name: 'Clients' });
            expect(
                toGroupPostInput({
                    description: ' Client work ',
                    lucide_icon: 'briefcase',
                    name: 'Clients',
                    private: true,
                }),
            ).toEqual({
                description: 'Client work',
                lucide_icon: 'briefcase',
                name: 'Clients',
                private: true,
            });
        });

        it.concurrent('checks the slug', ({ expect }) => {
            const values = groupSettingsFormValues(GROUP);
            for (const slug of ['clients-2', 'a']) {
                expect(
                    groupSettingsSchema.safeParse({ ...values, slug }).success,
                    slug,
                ).toBe(true);
            }
            for (const slug of ['Clients', '-a', 'a--b', 'a b']) {
                expect(
                    groupSettingsSchema.safeParse({ ...values, slug }).error
                        ?.issues[0]?.path,
                    slug,
                ).toEqual(['slug']);
            }
            const blank = groupSettingsSchema.safeParse({
                ...values,
                slug: '',
            });
            expect(blank.error?.issues).toHaveLength(1);
            expect(blank.error?.issues[0]?.code).toBe('invalid_type');
        });

        it.concurrent('sends only the changed settings', ({ expect }) => {
            const values = groupSettingsFormValues(GROUP);
            expect(toGroupPatchInput(values, GROUP)).toEqual({});
            expect(
                toGroupPatchInput(
                    {
                        ...values,
                        description: ' ',
                        private: true,
                        slug: 'clients-2',
                    },
                    GROUP,
                ),
            ).toEqual({ description: '', private: true, slug: 'clients-2' });
        });
    },
);
