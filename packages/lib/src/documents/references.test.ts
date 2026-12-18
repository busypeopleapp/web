import {
    answerKey,
    collectReferences,
    mentionReferenceKind,
    referenceChunks,
    referenceState,
    utcOccurrence,
} from '@busypeople/lib/documents/references';

import { describe, expect, it } from 'vitest';

describe('collectReferences', () => {
    it('finds mentions, page links, linked to-dos and widgets, once each', () => {
        const doc = {
            content: [
                {
                    content: [
                        {
                            attrs: { id: 'm1', kind: 'member' },
                            type: 'mention',
                        },
                        { text: ' and ', type: 'text' },
                        { attrs: { id: 'p1', kind: 'page' }, type: 'mention' },
                        {
                            attrs: { id: 'm1', kind: 'member' },
                            type: 'mention',
                        },
                    ],
                    type: 'paragraph',
                },
                { attrs: { document: 'p2' }, type: 'pageLink' },
                {
                    content: [
                        {
                            attrs: { checked: false, task: 't1' },
                            content: [{ type: 'paragraph' }],
                            type: 'taskItem',
                        },
                        {
                            attrs: { checked: false, task: null },
                            content: [{ type: 'paragraph' }],
                            type: 'taskItem',
                        },
                    ],
                    type: 'taskList',
                },
                {
                    attrs: { config: {}, kind: 'project.card', target: 'pr1' },
                    type: 'widget',
                },
                {
                    attrs: { config: {}, kind: 'task.progress', target: 't2' },
                    type: 'widget',
                },
            ],
            type: 'doc',
        };
        expect(collectReferences(doc)).toEqual([
            { id: 'm1', kind: 'member' },
            { id: 'p1', kind: 'document' },
            { id: 'p2', kind: 'document' },
            { id: 't1', kind: 'task' },
            { id: 'pr1', kind: 'project' },
            { id: 't2', kind: 'task' },
        ]);
    });

    it('skips unknown mention kinds and empty documents', () => {
        expect(
            collectReferences({
                content: [
                    {
                        attrs: { id: 'x', kind: 'mergeRequest' },
                        type: 'mention',
                    },
                ],
                type: 'doc',
            }),
        ).toEqual([]);
        expect(collectReferences(null)).toEqual([]);
    });
});

describe('mentionReferenceKind', () => {
    it('names the kind of item, null when unknown', () => {
        expect(mentionReferenceKind('page')).toBe('document');
        expect(mentionReferenceKind('member')).toBe('member');
        expect(mentionReferenceKind('toString')).toBeNull();
        expect(mentionReferenceKind(null)).toBeNull();
    });
});

describe('referenceChunks', () => {
    it('splits into calls of 100 at most', () => {
        const refs = Array.from({ length: 250 }, (_, i) => ({
            id: String(i),
            kind: 'member' as const,
        }));
        expect(referenceChunks(refs).map((c) => c.length)).toEqual([
            100, 100, 50,
        ]);
    });
});

describe('referenceState', () => {
    it('reads the flags, deleted first', () => {
        expect(referenceState({ deleted: true, restricted: true })).toBe(
            'deleted',
        );
        expect(referenceState({ restricted: true })).toBe('restricted');
        expect(referenceState({ removed: true })).toBe('removed');
        expect(referenceState({ trashed: true })).toBe('trashed');
        expect(referenceState({})).toBe('ok');
    });
});

describe('collectReferences, part 2', () => {
    it('finds quoted messages, event cards and files', () => {
        expect(
            collectReferences({
                content: [
                    {
                        attrs: { chat: 'c', message: 'msg' },
                        type: 'messageQuote',
                    },
                    {
                        attrs: { event: 'e', occurrence: null },
                        type: 'eventCard',
                    },
                    {
                        attrs: {
                            event: 'e',
                            occurrence: '2026-12-08T10:00:00+01:00',
                        },
                        type: 'eventCard',
                    },
                    { attrs: { 'busypeople.file': 'f1' }, type: 'image' },
                    { attrs: { 'busypeople.file': 'f2' }, type: 'attachment' },
                ],
                type: 'doc',
            }),
        ).toEqual([
            { id: 'msg', kind: 'message' },
            { id: 'e', kind: 'event' },
            { id: 'e', kind: 'event', occurrence: '2026-12-08T09:00:00Z' },
            { id: 'f1', kind: 'file' },
            { id: 'f2', kind: 'file' },
        ]);
    });
});

describe('utcOccurrence', () => {
    it('writes the start at UTC, to the second', () => {
        expect(utcOccurrence('2026-12-08T10:00:00+01:00')).toBe(
            '2026-12-08T09:00:00Z',
        );
        expect(utcOccurrence('2026-12-08T09:00:00.000Z')).toBe(
            '2026-12-08T09:00:00Z',
        );
        expect(utcOccurrence('soon')).toBeNull();
        expect(utcOccurrence(null)).toBeNull();
    });
});

describe('answerKey', () => {
    it('keys an occurrence by its start', () => {
        expect(
            answerKey({
                id: 'e',
                kind: 'event',
                occurrence: '2026-12-08T09:00:00Z',
            }),
        ).toBe('e/2026-12-08T09:00:00Z');
        expect(answerKey({ id: 'e', kind: 'event' })).toBe('e');
        expect(answerKey({ id: 'm', kind: 'member' })).toBe('m');
    });
});
