import {
    addReply,
    addThread,
    removeComment,
    replaceComment,
    type TaskThread,
    toggleReaction,
} from '@busypeople/app/pages/workspace/projects/tasks/comment-threads';
import type { DocumentsCommentOutput } from '@busypeople/server/client/api';

import { describe, expect, it } from 'vitest';

const comment = (
    id: string,
    overrides: Partial<DocumentsCommentOutput> = {},
): DocumentsCommentOutput => ({
    author: 'u1',
    body: `body-${id}`,
    content: { type: 'doc' },
    created_at: '2026-12-01T00:00:00Z',
    deleted_at: null,
    edited_at: null,
    edited_via_app: null,
    id,
    markdown: null,
    reactions: [],
    via_app: null,
    ...overrides,
});

const thread = (
    id: string,
    comments: DocumentsCommentOutput[],
): TaskThread => ({
    comments,
    created_at: '2026-12-01T00:00:00Z',
    created_by: 'u1',
    id,
    task: 't1',
});

describe('toggleReaction', () => {
    const threads = [
        thread('th1', [
            comment('c1', { reactions: [{ emoji: '👍', users: ['u2'] }] }),
        ]),
    ];

    it('adds the user to an emoji there, or a new emoji last', () => {
        const added = toggleReaction(threads, 'c1', '👍', 'me', true);
        expect(added[0]!.comments[0]!.reactions).toEqual([
            { emoji: '👍', users: ['u2', 'me'] },
        ]);
        const other = toggleReaction(threads, 'c1', '🎉', 'me', true);
        expect(other[0]!.comments[0]!.reactions).toEqual([
            { emoji: '👍', users: ['u2'] },
            { emoji: '🎉', users: ['me'] },
        ]);
    });

    it('changes nothing twice, and drops an emoji left without anyone', () => {
        const added = toggleReaction(threads, 'c1', '🎉', 'me', true);
        expect(toggleReaction(added, 'c1', '🎉', 'me', true)).toEqual(added);
        expect(toggleReaction(added, 'c1', '🎉', 'me', false)).toEqual(threads);
        expect(toggleReaction(threads, 'c1', '👍', 'me', false)).toEqual(
            threads,
        );
    });
});

describe('removeComment', () => {
    it('drops a reply', () => {
        const threads = [thread('th1', [comment('c1'), comment('c2')])];
        expect(
            removeComment(threads, 'c2', 'now')[0]!.comments.map((c) => c.id),
        ).toEqual(['c1']);
    });

    it('keeps a first comment with replies as a placeholder', () => {
        const threads = [thread('th1', [comment('c1'), comment('c2')])];
        const first = removeComment(threads, 'c1', 'now')[0]!.comments[0]!;
        expect(first.deleted_at).toBe('now');
        expect(first.content).toBeNull();
        expect(first.reactions).toEqual([]);
    });

    it('drops a thread left without a comment', () => {
        const threads = [
            thread('th1', [
                comment('c1', { deleted_at: 'before' }),
                comment('c2'),
            ]),
            thread('th2', [comment('c3')]),
        ];
        expect(removeComment(threads, 'c2', 'now').map((t) => t.id)).toEqual([
            'th2',
        ]);
        expect(removeComment(threads, 'c3', 'now').map((t) => t.id)).toEqual([
            'th1',
        ]);
    });
});

describe('adding and replacing', () => {
    it('adds a thread and a reply once, and replaces an edited comment', () => {
        const one = addThread([], thread('th1', [comment('c1')]));
        expect(addThread(one, one[0]!)).toBe(one);
        const replied = addReply(one, 'th1', comment('c2'));
        expect(addReply(replied, 'th1', comment('c2'))).toEqual(replied);
        expect(replied[0]!.comments.map((c) => c.id)).toEqual(['c1', 'c2']);
        const edited = replaceComment(
            replied,
            comment('c2', { edited_at: 'now' }),
        );
        expect(edited[0]!.comments[1]!.edited_at).toBe('now');
    });
});
