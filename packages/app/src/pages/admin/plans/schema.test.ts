import {
    planFormSchema,
    planFormValues,
    toPlanPatchInput,
    toPlanPostInput,
} from '@busypeople/app/pages/admin/plans/schema';
import type { PlansPlanOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const GB = 1024 * 1024 * 1024;

const plan = {
    call_hours: 20,
    call_participants: 8,
    created_at: '2026-01-01T00:00:00Z',
    description: 'For small teams',
    documents: null,
    features: ['chats'],
    id: 'q1',
    limits: { group_members: 20, message_length: 4000 },
    managed: false,
    messages: 1000,
    name: 'Team',
    projects: 5,
    storage: 2 * GB,
    updated_at: '2026-01-01T00:00:00Z',
    users: 10,
    workspaces: 3,
} as PlansPlanOutput;

describe.concurrent('@busypeople/app/pages/admin/plans/schema', () => {
    it.concurrent(
        'starts a new plan with every limit unlimited',
        ({ expect }) => {
            const values = planFormValues();
            expect(values.name).toBe('');
            expect(Object.values(values.unlimited).every(Boolean)).toBe(true);
        },
    );

    it.concurrent(
        'shows storage in GB and null limits as unlimited',
        ({ expect }) => {
            const values = planFormValues(plan);
            expect(values.storage).toBe(2);
            expect(values.unlimited.documents).toBe(true);
            expect(values.unlimited.users).toBe(false);
        },
    );

    it.concurrent(
        'requires a value for a limit that is not unlimited',
        ({ expect }) => {
            const values = planFormValues(plan);
            const result = planFormSchema.safeParse({
                ...values,
                users: null,
            });
            expect(result.success).toBe(false);
            expect(result.error?.issues[0]?.path).toEqual(['users']);
        },
    );

    it.concurrent(
        'accepts an unlimited limit without a value',
        ({ expect }) => {
            const values = planFormValues();
            expect(
                planFormSchema.safeParse({ ...values, name: 'A' }).success,
            ).toBe(true);
        },
    );

    it.concurrent('applies the API rules', ({ expect }) => {
        const values = planFormValues(plan);
        expect(planFormSchema.safeParse({ ...values, name: '' }).success).toBe(
            false,
        );
        expect(planFormSchema.safeParse({ ...values, users: -1 }).success).toBe(
            false,
        );
        expect(
            planFormSchema.safeParse({ ...values, users: 1.5 }).success,
        ).toBe(false);
    });

    it.concurrent('builds the create request', ({ expect }) => {
        const values = planFormValues(plan);
        expect(toPlanPostInput(values)).toEqual({
            call_hours: 20,
            call_participants: 8,
            description: 'For small teams',
            documents: null,
            features: ['chats'],
            limits: { group_members: 20, message_length: 4000 },
            messages: 1000,
            name: 'Team',
            projects: 5,
            storage: 2 * GB,
            users: 10,
        });
    });

    it.concurrent('sends only what changed when updating', ({ expect }) => {
        const values = planFormValues(plan);
        expect(toPlanPatchInput(values, plan)).toEqual({});

        values.storage = 3;
        values.unlimited.users = true;
        values.unlimited.documents = false;
        values.documents = 50;
        values.unlimited.call_participants = true;
        values.call_hours = 40;
        expect(toPlanPatchInput(values, plan)).toEqual({
            call_hours: 40,
            call_participants: -1,
            documents: 50,
            storage: 3 * GB,
            users: -1,
        });
    });

    it.concurrent('rounds storage, without changing it', ({ expect }) => {
        const odd = { ...plan, storage: 29_922_430_000 };
        const values = planFormValues(odd);
        expect(values.storage).toBe(27.87);
        // Saved for another field: the storage stays as it is.
        values.messages = 2000;
        expect(toPlanPatchInput(values, odd)).toEqual({ messages: 2000 });
    });

    it.concurrent(
        'sends its description, features and caps on creation',
        ({ expect }) => {
            const values = {
                ...planFormValues(),
                description: '  Free tier  ',
                features: ['chats', 'calendars'],
                name: 'Free',
                setting_limits: { group_members: 5, sync_months: null },
            };
            expect(toPlanPostInput(values)).toMatchObject({
                description: 'Free tier',
                features: ['calendars', 'chats'],
                limits: { group_members: 5 },
            });
            expect(
                toPlanPostInput({ ...values, description: ' ' }),
            ).not.toHaveProperty('description');
        },
    );

    it.concurrent(
        'updates the description, the features as a whole and caps by key',
        ({ expect }) => {
            const values = planFormValues(plan);
            expect(toPlanPatchInput(values, plan)).toEqual({});
            expect(
                toPlanPatchInput(
                    {
                        ...values,
                        description: '',
                        features: ['calendars', 'chats'],
                        setting_limits: {
                            group_members: 50,
                            message_length: null,
                            sync_months: 6,
                        },
                    },
                    plan,
                ),
            ).toEqual({
                description: '',
                features: ['calendars', 'chats'],
                limits: {
                    group_members: 50,
                    message_length: null,
                    sync_months: 6,
                },
            });
        },
    );

    it.concurrent('refuses a negative or partial cap', ({ expect }) => {
        const values = { ...planFormValues(plan), name: 'Team' };
        for (const bad of [-1, 2.5]) {
            expect(
                planFormSchema.safeParse({
                    ...values,
                    setting_limits: { group_members: bad },
                }).success,
            ).toBe(false);
        }
    });
});
