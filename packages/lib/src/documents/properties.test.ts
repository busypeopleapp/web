import {
    isDocumentStatus,
    reviewState,
    todayUTC,
} from '@busypeople/lib/documents/properties';

import { describe, expect, it } from 'vitest';

describe('page properties', () => {
    it('knows the statuses', () => {
        expect(isDocumentStatus('in_review')).toBe(true);
        expect(isDocumentStatus('done')).toBe(false);
        expect(isDocumentStatus(null)).toBe(false);
    });

    it('gives the UTC day', () => {
        expect(todayUTC(new Date('2026-11-30T23:30:00-05:00'))).toBe(
            '2026-12-01',
        );
    });

    it('says where a review stands', () => {
        expect(reviewState(null, '2026-11-30')).toBe('none');
        expect(reviewState('2026-12-01', '2026-11-30')).toBe('verified');
        expect(reviewState('2026-11-30', '2026-11-30')).toBe('due');
        expect(reviewState('2026-01-01', '2026-11-30')).toBe('due');
    });
});
