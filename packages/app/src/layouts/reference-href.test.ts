import { referenceHref } from '@busypeople/app/layouts/reference-href';

import { describe, expect, it } from 'vitest';

describe('referenceHref, for a document', () => {
    it('leads to a page, and through its owner for a description', () => {
        expect(referenceHref('document', 'd1', { profile: 'page' })).toBe(
            '/docs/d1',
        );
        for (const profile of ['task_description', 'milestone_description']) {
            expect(referenceHref('document', 'd1', { profile })).toBe(
                '/docs/d1/open',
            );
        }
    });

    it('leads to the thread of a comment', () => {
        expect(
            referenceHref('document', 'c1', {
                comment: { document: 'd1', thread: 't1' },
                profile: 'comment',
            }),
        ).toBe('/docs/d1?thread=t1');
        // The task's number is found on the way.
        expect(
            referenceHref('document', 'c1', {
                comment: { document: null, task: 'k1', thread: 't1' },
                profile: 'comment',
            }),
        ).toBe('/docs/c1/open');
    });

    it('leads nowhere for a comment an older server says nothing of', () => {
        expect(referenceHref('document', 'c1', { profile: 'comment' })).toBe(
            null,
        );
    });
});
