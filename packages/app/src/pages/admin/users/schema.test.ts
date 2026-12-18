import {
    toUserNamesPatchInputs,
    toUserPatchInput,
    toUserPostInput,
    userCreateFormSchema,
    userCreateFormValues,
    userEditFormSchema,
    userEditFormValues,
} from '@busypeople/app/pages/admin/users/schema';
import type { UsersUserDetailsOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const user = {
    active: true,
    created_at: '2026-01-01T00:00:00Z',
    email: 'user@example.com',
    id: 'u1',
    instance_admin: false,
    kind: 'person',
    locale: 'en_US',
    mfa_enabled: false,
    names: {
        '': { first_name: 'Ada', last_name: 'Lovelace' },
        acme: { nickname: 'Ada' },
    },
    password: true,
    time_zone: null,
    updated_at: '2026-01-01T00:00:00Z',
    workspaces: { acme: 'Acme', beta: 'Beta' },
} as UsersUserDetailsOutput;

describe.concurrent('@busypeople/app/pages/admin/users/schema', () => {
    it.concurrent('requires a valid email to create a user', ({ expect }) => {
        const values = userCreateFormValues();
        expect(userCreateFormSchema.safeParse(values).success).toBe(false);
        expect(
            userCreateFormSchema.safeParse({ ...values, email: 'nope' })
                .success,
        ).toBe(false);
        expect(
            userCreateFormSchema.safeParse({
                ...values,
                email: 'new@example.com',
            }).success,
        ).toBe(true);
    });

    it.concurrent(
        'needs names only to add the new user to workspaces',
        ({ expect }) => {
            const values = {
                ...userCreateFormValues(),
                email: 'new@example.com',
            };
            const joining = { ...values, workspaces: ['acme'] };
            const result = userCreateFormSchema.safeParse(joining);
            expect(result.error?.issues.map((i) => i.path)).toEqual([
                ['first_name'],
                ['last_name'],
            ]);
            expect(
                userCreateFormSchema.safeParse({
                    ...joining,
                    first_name: 'Ada',
                    last_name: 'Lovelace',
                }).success,
            ).toBe(true);
        },
    );

    it.concurrent(
        'builds the create request without the admin flag',
        ({ expect }) => {
            expect(
                toUserPostInput({
                    ...userCreateFormValues(),
                    email: 'new@example.com',
                    instance_admin: true,
                    workspaces: ['acme'],
                }),
            ).toEqual({ email: 'new@example.com' });
        },
    );

    it.concurrent(
        'lists the names of the instance, then of each workspace',
        ({ expect }) => {
            const values = userEditFormValues(user);
            expect(values.names.map((n) => n.slug)).toEqual([
                '',
                'acme',
                'beta',
            ]);
            expect(values.names[0]).toMatchObject({
                first_name: 'Ada',
                last_name: 'Lovelace',
                title: '',
            });
            expect(values.names[2]?.nickname).toBe('');
            expect(userEditFormSchema.safeParse(values).success).toBe(true);
        },
    );

    it.concurrent('applies the API rules to the names', ({ expect }) => {
        const values = userEditFormValues(user);
        values.names[1]!.title = 'Very long title';
        const result = userEditFormSchema.safeParse(values);
        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.path).toEqual(['names', 1, 'title']);
    });

    it.concurrent('sends only what changed when updating', ({ expect }) => {
        const values = userEditFormValues(user);
        expect(toUserPatchInput(values, user)).toEqual({});
        expect(toUserNamesPatchInputs(values, user)).toEqual([]);

        values.active = false;
        values.locale = 'fr_FR';
        values.password = 'secret';
        expect(toUserPatchInput(values, user)).toEqual({
            active: false,
            locale: 'fr_FR',
            password: 'secret',
        });
    });

    it.concurrent(
        'sends the changed names per scope, null to clear one',
        ({ expect }) => {
            const values = userEditFormValues(user);
            values.names[0]!.last_name = '';
            values.names[2]!.first_name = 'Augusta';
            expect(toUserNamesPatchInputs(values, user)).toEqual([
                { input: { last_name: null }, slug: '' },
                { input: { first_name: 'Augusta' }, slug: 'beta' },
            ]);
        },
    );
});
