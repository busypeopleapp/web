import {
    emptyGroup,
    groupSchema,
    groupValues,
    toGroupPatchInput,
    toGroupPostInput,
} from '@busypeople/app/pages/workspace/groups/schema';
import type { WorkspacesGroupOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const group: WorkspacesGroupOutput = {
    created_at: '2026-11-01T00:00:00Z',
    description: 'Support people',
    id: '0190a0e0-0000-7000-8000-000000000001',
    members_count: 3,
    name: 'Support',
    updated_at: '2026-11-01T00:00:00Z',
};

describe.concurrent('@busypeople/app/pages/workspace/groups/schema', () => {
    it.concurrent('requires a name, up to 128 characters', ({ expect }) => {
        expect(
            groupSchema.safeParse({ ...emptyGroup, name: ' ' }).success,
        ).toBe(false);
        expect(
            groupSchema.safeParse({ ...emptyGroup, name: 'n'.repeat(129) })
                .success,
        ).toBe(false);
        expect(
            groupSchema.safeParse({
                description: 'd'.repeat(1025),
                name: 'Ops',
            }).success,
        ).toBe(false);
        expect(
            groupSchema.safeParse({ ...emptyGroup, name: 'Ops' }).success,
        ).toBe(true);
    });

    it.concurrent('builds the creation request', ({ expect }) => {
        expect(toGroupPostInput({ description: '  ', name: ' Ops ' })).toEqual({
            description: undefined,
            name: 'Ops',
        });
    });

    it.concurrent(
        'sends only what changed, an empty description clears it',
        ({ expect }) => {
            expect(toGroupPatchInput(group, groupValues(group))).toEqual({});
            expect(
                toGroupPatchInput(group, {
                    description: '',
                    name: 'Help desk',
                }),
            ).toEqual({ description: '', name: 'Help desk' });
        },
    );
});
