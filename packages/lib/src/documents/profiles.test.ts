import {
    profileAllowsMark,
    profileAllowsNode,
} from '@busypeople/lib/documents/profiles';

import { describe, expect, it } from 'vitest';

describe('editor profiles', () => {
    it('lets pages hold everything', () => {
        for (const node of ['table', 'widget', 'pageLink', 'callout']) {
            expect(profileAllowsNode('page', node)).toBe(true);
        }
        expect(profileAllowsMark('page', 'comment')).toBe(true);
    });

    it('lets descriptions hold tables and page links, not widgets or threads', () => {
        for (const profile of [
            'task_description',
            'milestone_description',
        ] as const) {
            for (const node of [
                'callout',
                'attachment',
                'table',
                'tableRow',
                'tableHeader',
                'tableCell',
                'pageLink',
            ]) {
                expect(profileAllowsNode(profile, node)).toBe(true);
            }
            expect(profileAllowsNode(profile, 'widget')).toBe(false);
            expect(profileAllowsMark(profile, 'comment')).toBe(false);
        }
    });

    it('keeps comment bodies to basic formatting and code blocks', () => {
        for (const node of [
            'paragraph',
            'blockquote',
            'image',
            'mention',
            'codeBlock',
        ]) {
            expect(profileAllowsNode('comment', node)).toBe(true);
        }
        for (const node of [
            'heading',
            'table',
            'pageLink',
            'attachment',
            'callout',
        ]) {
            expect(profileAllowsNode('comment', node)).toBe(false);
        }
        expect(profileAllowsMark('comment', 'highlight')).toBe(true);
        expect(profileAllowsMark('comment', 'comment')).toBe(false);
    });

    it('takes custom emoji in every profile', () => {
        for (const profile of [
            'comment',
            'milestone_description',
            'page',
            'task_description',
        ] as const) {
            expect(profileAllowsNode(profile, 'customEmoji')).toBe(true);
        }
    });

    it('knows nothing it was not told', () => {
        expect(profileAllowsNode('page', 'iframe')).toBe(false);
        expect(profileAllowsMark('page', 'textStyle')).toBe(false);
    });
});
