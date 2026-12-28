import {
    isKnownNotification,
    notificationTarget,
    notificationTargets,
    notificationText,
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
        expect(isKnownNotification('task.assigned')).toBe(true);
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

describe('notificationTargets', () => {
    it('reads a list of ids from the data', () => {
        expect(notificationTargets({ tasks: ['t1'] }, 'tasks')).toEqual(['t1']);
        expect(notificationTargets({ tasks: ['t1', 't2'] }, 'tasks')).toEqual([
            't1',
            't2',
        ]);
    });

    it('leaves out what is not an id', () => {
        expect(notificationTargets({ tasks: ['', 3, 't1'] }, 'tasks')).toEqual([
            't1',
        ]);
        expect(notificationTargets({ tasks: 't1' }, 'tasks')).toEqual([]);
        expect(notificationTargets({}, 'tasks')).toEqual([]);
        expect(notificationTargets(undefined, 'tasks')).toEqual([]);
    });
});

describe('notificationText', () => {
    const read = (reason: unknown, locale = 'fr_FR') =>
        notificationText({ reason }, 'reason', locale);

    it("reads the text in the user's locale, else in en_US", () => {
        const both = { en_US: 'Not set up.', fr_FR: 'Pas configuré.' };
        expect(read(both)).toEqual({ locale: 'fr_FR', text: 'Pas configuré.' });
        expect(read(both, 'de_DE')).toEqual({
            locale: 'en_US',
            text: 'Not set up.',
        });
        expect(read({ en_US: 'Not set up.', fr_FR: ' ' })).toEqual({
            locale: 'en_US',
            text: 'Not set up.',
        });
    });

    it('reads nothing from anything else', () => {
        for (const reason of [
            undefined,
            null,
            'Not set up.',
            3,
            [],
            ['Not set up.'],
            {},
            { en_US: '' },
            { en_US: 3 },
            { en_US: { text: 'Not set up.' } },
        ]) {
            expect(read(reason)).toBeNull();
        }
        expect(notificationText(undefined, 'reason', 'en_US')).toBeNull();
    });
});
