/**
 * Links to one block of a document: the URL's hash names its stored id
 * (`busypeople.id`), which the editor renders as `data-busypeople.id`.
 */

/** What a block id looks like: a UUID, or any id of letters and dashes. */
const BLOCK_ID = /^[\w-]{1,64}$/;

const PREFIX = '#block-';

/** The hash that leads to a block, or nothing for no (or a bad) id. */
export function blockHash(id: null | string | undefined): string {
    return id && BLOCK_ID.test(id) ? `${PREFIX}${id}` : '';
}

/** The block a URL's hash leads to, if any. */
export function blockFromHash(hash: string): null | string {
    if (!hash.startsWith(PREFIX)) return null;
    let id: string;
    try {
        id = decodeURIComponent(hash.slice(PREFIX.length));
    } catch {
        return null;
    }
    return BLOCK_ID.test(id) ? id : null;
}

/** The CSS selector of a block's element, from its id. */
export function blockSelector(id: string): null | string {
    return BLOCK_ID.test(id) ? `[data-busypeople\\.id="${id}"]` : null;
}

const TODO_PREFIX = '#todo-';

/**
 * The hash that leads to the to-do linked to a task (`#todo-<task id>`),
 * or nothing for no (or a bad) id: the editor renders a linked to-do with
 * `data-task`.
 */
export function todoHash(taskId: null | string | undefined): string {
    return taskId && BLOCK_ID.test(taskId) ? `${TODO_PREFIX}${taskId}` : '';
}

/**
 * The CSS selector of what a URL's hash leads to: a block
 * (`#block-<id>`), or the first to-do linked to a task (`#todo-<id>`).
 */
export function hashSelector(hash: string): null | string {
    const block = blockFromHash(hash);
    if (block) return blockSelector(block);
    if (!hash.startsWith(TODO_PREFIX)) return null;
    let id: string;
    try {
        id = decodeURIComponent(hash.slice(TODO_PREFIX.length));
    } catch {
        return null;
    }
    return BLOCK_ID.test(id)
        ? `[data-type="taskItem"][data-task="${id}"]`
        : null;
}
