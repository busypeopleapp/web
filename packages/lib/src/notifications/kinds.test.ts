import {
    isKnownNotification,
    notificationTarget,
} from '@busypeople/lib/notifications/kinds';

import { describe, expect, it } from 'vitest';

describe('isKnownNotification', () => {
    it('knows document mentions and reviews due', () => {
        expect(isKnownNotification('document.mention')).toBe(true);
        expect(isKnownNotification('document.review_due')).toBe(true);
        expect(isKnownNotification('document.reminder')).toBe(true);
        expect(isKnownNotification('chat.reminder')).toBe(true);
        expect(isKnownNotification('document.comment')).toBe(true);
        expect(isKnownNotification('document.approval')).toBe(true);
        expect(isKnownNotification('document.updated')).toBe(true);
        expect(isKnownNotification('workspace.export_ready')).toBe(true);
        expect(isKnownNotification('workspace.export_failed')).toBe(true);
        expect(isKnownNotification('review.requested')).toBe(false);
    });
});

describe('notificationTarget', () => {
    it('reads an id from the data', () => {
        expect(notificationTarget({ document: 'd1' }, 'document')).toBe('d1');
        expect(notificationTarget({ document: '' }, 'document')).toBeNull();
        expect(notificationTarget(undefined, 'document')).toBeNull();
        expect(notificationTarget({ document: 3 }, 'document')).toBeNull();
    });
});
