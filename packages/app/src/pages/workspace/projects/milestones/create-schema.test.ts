import {
    milestoneCreateFormSchema,
    milestoneCreateFormValues,
    milestoneNameSchema,
    toDueDateInput,
    toMilestonePostInput,
} from '@busypeople/app/pages/workspace/projects/milestones/create-schema';
import { DateTime } from '@busypeople/lib/time/types';

import { describe, it } from 'vitest';

describe.concurrent(
    '@busypeople/app/pages/workspace/projects/milestones/create-schema',
    () => {
        it.concurrent('starts a new milestone empty', ({ expect }) => {
            expect(milestoneCreateFormValues()).toEqual({
                description: null,
                dueDate: null,
                name: '',
            });
        });

        it.concurrent('requires a name that is not blank', ({ expect }) => {
            for (const name of ['', '   ']) {
                const result = milestoneCreateFormSchema.safeParse({
                    ...milestoneCreateFormValues(),
                    name,
                });
                expect(result.success).toBe(false);
                expect(result.error?.issues[0]?.path).toEqual(['name']);
            }
        });

        it.concurrent(
            'takes a name of 1 to 128 characters, not blank',
            ({ expect }) => {
                expect(milestoneNameSchema.safeParse(' v1 ').success).toBe(
                    true,
                );
                expect(
                    milestoneNameSchema.safeParse('a'.repeat(128)).success,
                ).toBe(true);
                expect(milestoneNameSchema.safeParse('   ').success).toBe(
                    false,
                );
                expect(
                    milestoneNameSchema.safeParse('a'.repeat(129)).success,
                ).toBe(false);
            },
        );

        it.concurrent('applies the API rules', ({ expect }) => {
            const values = { ...milestoneCreateFormValues(), name: 'v1' };
            expect(milestoneCreateFormSchema.safeParse(values).success).toBe(
                true,
            );
            expect(
                milestoneCreateFormSchema.safeParse({
                    ...values,
                    name: 'a'.repeat(129),
                }).success,
            ).toBe(false);
            expect(
                milestoneCreateFormSchema.safeParse({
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
                expect(toDueDateInput(null)).toBeNull();
                expect(toDueDateInput(DateTime.invalid('bad'))).toBeNull();
            },
        );

        it.concurrent(
            'builds the create request with a trimmed name',
            ({ expect }) => {
                expect(
                    toMilestonePostInput({
                        ...milestoneCreateFormValues(),
                        name: ' v1 ',
                    }),
                ).toEqual({ name: 'v1' });
                expect(
                    toMilestonePostInput({
                        description: null,
                        dueDate: DateTime.fromISO('2026-12-01T00:00:00Z', {
                            zone: 'utc',
                        }),
                        name: 'v1',
                    }),
                ).toEqual({ due_date: '2026-12-01T00:00:00.000Z', name: 'v1' });
            },
        );
    },
);
