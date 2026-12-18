import {
    milestoneDetailsFormSchema,
    milestoneDetailsFormValues,
    toMilestonePatchInput,
} from '@busypeople/app/pages/workspace/projects/milestones/details-schema';
import { DateTime } from '@busypeople/lib/time/types';

import { describe, it } from 'vitest';

describe.concurrent(
    '@busypeople/app/pages/workspace/projects/milestones/details-schema',
    () => {
        const milestone = { due_date: '2026-12-01T00:00:00Z', name: 'v1' };

        it.concurrent('starts from the milestone', ({ expect }) => {
            const values = milestoneDetailsFormValues(milestone);
            expect(values.name).toBe('v1');
            expect(values.dueDate?.toMillis()).toBe(
                Date.parse('2026-12-01T00:00:00Z'),
            );
            expect(milestoneDetailsFormValues({ name: 'v1' })).toEqual({
                dueDate: null,
                name: 'v1',
            });
        });

        it.concurrent('requires a name that is not blank', ({ expect }) => {
            for (const name of ['', '   ']) {
                const result = milestoneDetailsFormSchema.safeParse({
                    dueDate: null,
                    name,
                });
                expect(result.success).toBe(false);
                expect(result.error?.issues[0]?.path).toEqual(['name']);
            }
        });

        it.concurrent('applies the API rules', ({ expect }) => {
            const values = milestoneDetailsFormValues(milestone);
            expect(milestoneDetailsFormSchema.safeParse(values).success).toBe(
                true,
            );
            expect(
                milestoneDetailsFormSchema.safeParse({
                    ...values,
                    name: 'a'.repeat(129),
                }).success,
            ).toBe(false);
            expect(
                milestoneDetailsFormSchema.safeParse({
                    ...values,
                    dueDate: '2026-12-01',
                }).success,
            ).toBe(false);
        });

        it.concurrent('returns null when nothing changed', ({ expect }) => {
            expect(
                toMilestonePatchInput(milestone, {
                    // Same instant, another time zone.
                    dueDate: DateTime.fromISO('2026-12-01T01:00:00', {
                        zone: 'Europe/Paris',
                    }),
                    name: ' v1 ',
                }),
            ).toBeNull();
            expect(
                toMilestonePatchInput(
                    { name: 'v1' },
                    { dueDate: null, name: 'v1' },
                ),
            ).toBeNull();
        });

        it.concurrent(
            'sends the changed fields, null to remove the due date',
            ({ expect }) => {
                expect(
                    toMilestonePatchInput(milestone, {
                        dueDate: null,
                        name: ' v2 ',
                    }),
                ).toEqual({ due_date: null, name: 'v2' });
                expect(
                    toMilestonePatchInput(milestone, {
                        dueDate: DateTime.fromISO('2026-12-02T00:00:00Z', {
                            zone: 'utc',
                        }),
                        name: 'v1',
                    }),
                ).toEqual({ due_date: '2026-12-02T00:00:00.000Z' });
            },
        );
    },
);
