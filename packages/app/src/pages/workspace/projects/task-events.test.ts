import {
    createBatcher,
    parseTaskCommentEvent,
    parseTaskEvent,
} from '@busypeople/app/pages/workspace/projects/task-events';

import { afterEach, describe, expect, it, vi } from 'vitest';

const frame = (data: unknown, workspace = 'w1', type = 'project.event') => ({
    data,
    type,
    workspace,
});

describe('parseTaskCommentEvent', () => {
    it('reads a subtask comment, with its count', () => {
        expect(
            parseTaskCommentEvent(
                frame({
                    data: {
                        comment: 'c1',
                        comments_count: 3,
                        parent_task: 't1',
                        project: 'p1',
                        task: 't2',
                        thread: 'th1',
                    },
                    project: 'p1',
                    type: 'task.comment.created',
                }),
                'w1',
                'p1',
            ),
        ).toEqual({
            comment: 'c1',
            commentsCount: 3,
            parentTask: 't1',
            task: 't2',
            thread: 'th1',
            type: 'task.comment.created',
        });
    });

    it('reads a reaction, without a count', () => {
        expect(
            parseTaskCommentEvent(
                frame({
                    data: {
                        comment: 'c1',
                        emoji: '👍',
                        project: 'p1',
                        task: 't1',
                        thread: 'th1',
                        user: 'u1',
                    },
                    project: 'p1',
                    type: 'task.comment.reaction.added',
                }),
                'w1',
                'p1',
            ),
        ).toMatchObject({ commentsCount: null, parentTask: null });
    });

    it('ignores task events, other projects and other workspaces', () => {
        const data = {
            data: { comment: 'c1', task: 't1', thread: 'th1' },
            project: 'p1',
            type: 'task.comment.updated',
        };
        expect(parseTaskCommentEvent(frame(data), 'w1', 'p2')).toBeNull();
        expect(parseTaskCommentEvent(frame(data, 'w2'), 'w1', 'p1')).toBeNull();
        expect(
            parseTaskCommentEvent(
                frame({
                    data: { id: 't1' },
                    project: 'p1',
                    type: 'task.updated',
                }),
                'w1',
                'p1',
            ),
        ).toBeNull();
        expect(parseTaskEvent(frame(data), 'w1', 'p1')).toBeNull();
    });
});

describe('parseTaskEvent', () => {
    it('reads a subtask event, with its parent', () => {
        expect(
            parseTaskEvent(
                frame({
                    data: { id: 't2', parent_task: 't1' },
                    project: 'p1',
                    type: 'task.updated',
                }),
                'w1',
                'p1',
            ),
        ).toEqual({ id: 't2', parentTask: 't1', type: 'task.updated' });
    });

    it('reads a top-level task event, without a parent', () => {
        expect(
            parseTaskEvent(
                frame({
                    data: { id: 't1' },
                    project: 'p1',
                    type: 'task.deleted',
                }),
                'w1',
                'p1',
            ),
        ).toEqual({ id: 't1', parentTask: null, type: 'task.deleted' });
    });

    it('ignores other projects, workspaces, kinds and frames', () => {
        const data = {
            data: { id: 't1' },
            project: 'p1',
            type: 'task.updated',
        };
        expect(parseTaskEvent(frame(data), 'w1', 'p2')).toBeNull();
        expect(parseTaskEvent(frame(data, 'w2'), 'w1', 'p1')).toBeNull();
        expect(
            parseTaskEvent(frame(data, 'w1', 'chat.event'), 'w1', 'p1'),
        ).toBeNull();
        expect(
            parseTaskEvent(
                frame({ ...data, type: 'labels.changed' }),
                'w1',
                'p1',
            ),
        ).toBeNull();
        expect(
            parseTaskEvent(frame({ ...data, data: {} }), 'w1', 'p1'),
        ).toBeNull();
        expect(parseTaskEvent(frame(undefined), 'w1', 'p1')).toBeNull();
    });
});

describe('createBatcher', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('hands a burst over once, each key once', () => {
        vi.useFakeTimers();
        const flush = vi.fn();
        const batcher = createBatcher(100, flush);
        batcher.add('a');
        batcher.add('b');
        batcher.add('a');
        expect(flush).not.toHaveBeenCalled();
        vi.advanceTimersByTime(100);
        expect(flush).toHaveBeenCalledTimes(1);
        expect(flush).toHaveBeenCalledWith(new Set(['a', 'b']));

        batcher.add('c');
        vi.advanceTimersByTime(100);
        expect(flush).toHaveBeenLastCalledWith(new Set(['c']));
    });

    it('drops what is pending when cancelled', () => {
        vi.useFakeTimers();
        const flush = vi.fn();
        const batcher = createBatcher(100, flush);
        batcher.add('a');
        batcher.cancel();
        vi.advanceTimersByTime(200);
        expect(flush).not.toHaveBeenCalled();
    });
});
