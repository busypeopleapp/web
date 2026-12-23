import * as React from 'react';

import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** A task created, changed or deleted in a project, as heard live. */
export interface ITaskEvent {
    id: string;
    /** The parent, for a subtask. */
    parentTask: null | string;
    type: 'task.created' | 'task.deleted' | 'task.updated';
}

const TYPES = new Set<string>(['task.created', 'task.deleted', 'task.updated']);

/**
 * A `project.event` frame about a task of this project, or null. Its
 * `data` is `{type, project, data: {id, parent_task}}`: identifiers only,
 * the task is read back through REST.
 */
export function parseTaskEvent(
    frame: Pick<IRealtimeFrame, 'data' | 'type' | 'workspace'>,
    workspaceId: string,
    projectId: string,
): ITaskEvent | null {
    if (frame.type !== 'project.event' || frame.workspace !== workspaceId) {
        return null;
    }
    const data = frame.data as
        | undefined
        | {
              data?: { id?: unknown; parent_task?: unknown };
              project?: unknown;
              type?: unknown;
          };
    if (
        data?.project !== projectId ||
        typeof data.type !== 'string' ||
        !TYPES.has(data.type) ||
        typeof data.data?.id !== 'string'
    ) {
        return null;
    }
    return {
        id: data.data.id,
        parentTask:
            typeof data.data.parent_task === 'string'
                ? data.data.parent_task
                : null,
        type: data.type as ITaskEvent['type'],
    };
}

/**
 * Calls `onEvent` for each task event of the project, heard live. The
 * latest `onEvent` is called; it need not be stable.
 */
export function useTaskEvents(
    projectId: string | undefined,
    onEvent: (event: ITaskEvent) => void,
) {
    const { subscribe } = useRealtime();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const latest = React.useRef(onEvent);
    React.useEffect(() => {
        latest.current = onEvent;
    });
    React.useEffect(() => {
        if (!workspaceId || !projectId) return;
        return subscribe((frame) => {
            const event = parseTaskEvent(frame, workspaceId, projectId);
            if (event) latest.current(event);
        });
    }, [subscribe, workspaceId, projectId]);
}

/** A comment on a task written, changed or reacted to, as heard live. */
export interface ITaskCommentEvent {
    comment: string;
    /** The task's comments, after a comment written, edited or deleted. */
    commentsCount: null | number;
    /** The parent, for a subtask's comment. */
    parentTask: null | string;
    task: string;
    thread: string;
    type:
        | 'task.comment.created'
        | 'task.comment.deleted'
        | 'task.comment.reaction.added'
        | 'task.comment.reaction.removed'
        | 'task.comment.updated';
}

const COMMENT_TYPES = new Set<string>([
    'task.comment.created',
    'task.comment.deleted',
    'task.comment.reaction.added',
    'task.comment.reaction.removed',
    'task.comment.updated',
]);

/**
 * A `project.event` frame about a comment on a task of this project, or
 * null. Its `data` is `{type, project, data}`, the inner data naming the
 * task (`parent_task` for a subtask), `thread`, `comment` and
 * `comments_count`: the threads are read back through REST.
 */
export function parseTaskCommentEvent(
    frame: Pick<IRealtimeFrame, 'data' | 'type' | 'workspace'>,
    workspaceId: string,
    projectId: string,
): ITaskCommentEvent | null {
    if (frame.type !== 'project.event' || frame.workspace !== workspaceId) {
        return null;
    }
    const data = frame.data as
        | undefined
        | {
              data?: {
                  comment?: unknown;
                  comments_count?: unknown;
                  parent_task?: unknown;
                  task?: unknown;
                  thread?: unknown;
              };
              project?: unknown;
              type?: unknown;
          };
    const event = data?.data;
    if (
        data?.project !== projectId ||
        typeof data.type !== 'string' ||
        !COMMENT_TYPES.has(data.type) ||
        typeof event?.task !== 'string' ||
        typeof event.thread !== 'string' ||
        typeof event.comment !== 'string'
    ) {
        return null;
    }
    return {
        comment: event.comment,
        commentsCount:
            typeof event.comments_count === 'number'
                ? event.comments_count
                : null,
        parentTask:
            typeof event.parent_task === 'string' ? event.parent_task : null,
        task: event.task,
        thread: event.thread,
        type: data.type as ITaskCommentEvent['type'],
    };
}

/**
 * Calls `onEvent` for each comment event of the project's tasks, heard
 * live. The latest `onEvent` is called; it need not be stable.
 */
export function useTaskCommentEvents(
    projectId: string | undefined,
    onEvent: (event: ITaskCommentEvent) => void,
) {
    const { subscribe } = useRealtime();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const latest = React.useRef(onEvent);
    React.useEffect(() => {
        latest.current = onEvent;
    });
    React.useEffect(() => {
        if (!workspaceId || !projectId) return;
        return subscribe((frame) => {
            const event = parseTaskCommentEvent(frame, workspaceId, projectId);
            if (event) latest.current(event);
        });
    }, [subscribe, workspaceId, projectId]);
}

/** How long live task events are gathered before reading them again. */
export const LIVE_BATCH_MS = 300;

/**
 * How many changed tasks are read again one by one: past it (many come at
 * once after a cut), the whole list is.
 */
export const LIVE_READS_MAX = 10;

/**
 * Gathers keys heard in a burst (a subtask change sends its own event and
 * its parent's), then hands them over once, `delay` ms after the first.
 */
export function createBatcher(
    delay: number,
    flush: (keys: Set<string>) => void,
): { add: (key: string) => void; cancel: () => void } {
    let keys = new Set<string>();
    let timer: null | ReturnType<typeof setTimeout> = null;
    return {
        add(key) {
            keys.add(key);
            timer ??= setTimeout(() => {
                const batch = keys;
                keys = new Set();
                timer = null;
                flush(batch);
            }, delay);
        },
        cancel() {
            if (timer) clearTimeout(timer);
            timer = null;
            keys = new Set();
        },
    };
}
