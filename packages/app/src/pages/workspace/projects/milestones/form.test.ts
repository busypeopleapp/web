import {
    isOverdue,
    milestonePatchInput,
    milestonePostInput,
} from '@busypeople/app/pages/workspace/projects/milestones/form';
import { DateTime } from '@busypeople/lib/time/types';

import { describe, expect, it } from 'vitest';

describe('milestonePostInput', () => {
    it('trims the name and only sends a set due date', () => {
        expect(milestonePostInput({ dueDate: null, name: ' v1 ' })).toEqual({
            name: 'v1',
        });
        expect(
            milestonePostInput({ dueDate: '2026-12-01T00:00:00Z', name: 'v1' }),
        ).toEqual({ due_date: '2026-12-01T00:00:00Z', name: 'v1' });
    });
});

describe('milestonePatchInput', () => {
    const milestone = { due_date: '2026-12-01T00:00:00Z', name: 'v1' };

    it('returns null when nothing changed', () => {
        expect(
            milestonePatchInput(milestone, {
                dueDate: '2026-12-01T00:00:00Z',
                name: 'v1 ',
            }),
        ).toBeNull();
    });

    it('sends changed fields, null to remove the due date', () => {
        expect(
            milestonePatchInput(milestone, { dueDate: null, name: 'v2' }),
        ).toEqual({ due_date: null, name: 'v2' });
        expect(
            milestonePatchInput({ name: 'v1' }, { dueDate: null, name: 'v1' }),
        ).toBeNull();
    });
});

describe('isOverdue', () => {
    const now = DateTime.fromISO('2026-06-01T00:00:00Z', { zone: 'utc' });

    it('is true for an open milestone past its due date', () => {
        expect(isOverdue({ due_date: '2026-05-01T00:00:00Z' }, now)).toBe(true);
        expect(isOverdue({ due_date: '2026-07-01T00:00:00Z' }, now)).toBe(
            false,
        );
        expect(isOverdue({}, now)).toBe(false);
        // On its due day, not yet: the day isn't over.
        expect(
            isOverdue(
                { due_date: '2026-06-01T00:00:00Z' },
                DateTime.fromISO('2026-06-01T18:00:00Z', { zone: 'utc' }),
            ),
        ).toBe(false);
        expect(
            isOverdue(
                {
                    completed_at: '2026-05-02T00:00:00Z',
                    due_date: '2026-05-01T00:00:00Z',
                },
                now,
            ),
        ).toBe(false);
    });
});
