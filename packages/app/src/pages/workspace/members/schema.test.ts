import {
    memberAddDefaults,
    memberAddSchema,
    memberNamesOf,
    memberNamesSchema,
    toMemberPatchInput,
    toMemberPostInput,
} from '@busypeople/app/pages/workspace/members/schema';
import type { WorkspacesWorkspaceMemberOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const member: WorkspacesWorkspaceMemberOutput = {
    account: 'active',
    email: 'ada@example.com',
    first_name: 'Ada',
    is_admin: false,
    kind: 'person',
    last_name: 'Lovelace',
    nickname: 'ada',
    picture: null,
    position: null,
    removed: false,
    since: '2026-01-01T00:00:00Z',
    time_zone: null,
    user_id: '0190a0e0-0000-7000-8000-000000000001',
};

describe.concurrent('@busypeople/app/pages/workspace/members/schema', () => {
    it.concurrent(
        'requires an email, a first and a last name',
        ({ expect }) => {
            const result = memberAddSchema.safeParse({
                ...memberAddDefaults,
                first_name: '  ',
            });
            expect(result.success).toBe(false);
            expect(
                result.error?.issues.map((i) => i.path.join('.')).sort(),
            ).toEqual(['email', 'first_name', 'last_name']);
        },
    );

    it.concurrent('caps each name at the server limits', ({ expect }) => {
        const result = memberNamesSchema.safeParse({
            ...memberNamesOf(member),
            nickname: 'n'.repeat(65),
            title: 't'.repeat(9),
        });
        expect(
            result.error?.issues.map((i) => i.path.join('.')).sort(),
        ).toEqual(['nickname', 'title']);
    });

    it.concurrent('builds the add request', ({ expect }) => {
        expect(
            toMemberPostInput({
                ...memberAddDefaults,
                email: ' grace@example.com ',
                first_name: ' Grace ',
                last_name: 'Hopper',
                nickname: '  ',
            }),
        ).toEqual({
            admin: undefined,
            email: 'grace@example.com',
            first_name: 'Grace',
            last_name: 'Hopper',
            locale: undefined,
            middle_name: undefined,
            nickname: undefined,
            title: undefined,
        });
        expect(
            toMemberPostInput({
                ...memberAddDefaults,
                admin: true,
                email: 'g@example.com',
                first_name: 'G',
                last_name: 'H',
                locale: 'fr_FR',
            }),
        ).toMatchObject({ admin: true, locale: 'fr_FR' });
    });

    it.concurrent('sends the projects and groups picked', ({ expect }) => {
        expect(
            toMemberPostInput({
                ...memberAddDefaults,
                email: 'g@example.com',
                first_name: 'G',
                groups: ['group-1'],
                last_name: 'H',
                projects: ['project-1', 'project-2'],
            }),
        ).toMatchObject({
            groups: ['group-1'],
            projects: ['project-1', 'project-2'],
        });
    });

    it.concurrent('sends only the names changed', ({ expect }) => {
        expect(toMemberPatchInput(member, memberNamesOf(member))).toEqual({});
        expect(
            toMemberPatchInput(member, {
                ...memberNamesOf(member),
                last_name: ' Byron ',
                nickname: '',
                title: 'Dr',
            }),
        ).toEqual({ last_name: 'Byron', nickname: '', title: 'Dr' });
    });

    it('takes the server’s lengths, the position’s 100 included', ({
        expect,
    }) => {
        const limits = {
            first_name: 128,
            last_name: 128,
            middle_name: 128,
            nickname: 64,
            position: 100,
            title: 8,
        } as const;
        const valid = {
            ...memberAddDefaults,
            email: 'g@example.com',
            first_name: 'G',
            last_name: 'H',
        };
        for (const [field, max] of Object.entries(limits)) {
            expect(
                memberAddSchema.safeParse({
                    ...valid,
                    [field]: 'a'.repeat(max),
                }).success,
            ).toBe(true);
            expect(
                memberAddSchema.safeParse({
                    ...valid,
                    [field]: 'a'.repeat(max + 1),
                }).success,
            ).toBe(false);
        }
    });
});
