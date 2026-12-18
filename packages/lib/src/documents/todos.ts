/**
 * The to-do a reminder stands for, in a page's content: the first date of
 * a to-do is its reminder, and a to-do linked to a task (`task`) is done
 * as its task is.
 */

/** A node of a page's content. */
interface INode {
    attrs?: Record<string, unknown>;
    content?: INode[];
    type?: string;
}

/** The first date of a node (`YYYY-MM-DD`), in reading order. */
function firstDate(node: INode): null | string {
    if (node.type === 'dateMention') {
        return typeof node.attrs?.date === 'string' ? node.attrs.date : null;
    }
    for (const child of node.content ?? []) {
        const date = firstDate(child);
        if (date) return date;
    }
    return null;
}

/** The to-dos of a node, itself first. */
function todos(node: INode): INode[] {
    const own = node.type === 'taskItem' ? [node] : [];
    return [...own, ...(node.content ?? []).flatMap(todos)];
}

/**
 * The to-do of a reminder: in the top-level block `block` (the whole page
 * when null), the to-do whose first date is `date`. Its linked task, and
 * whether it's checked; `null` when not found.
 */
export function findTodo(
    content: unknown,
    block: null | string,
    date: string,
): { checked: boolean; task: null | string } | null {
    const doc = content as INode | null;
    const blocks = doc?.content ?? [];
    const scope = block
        ? blocks.filter((b) => b.attrs?.['busypeople.id'] === block)
        : blocks;
    for (const todo of scope.flatMap(todos)) {
        if (firstDate(todo) !== date) continue;
        const task = todo.attrs?.task;
        return {
            checked: todo.attrs?.checked === true,
            task: typeof task === 'string' && task ? task : null,
        };
    }
    return null;
}
