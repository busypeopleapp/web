import type { Editor } from '@tiptap/core';

/** The date chip each editor opens next, where it was just inserted. */
const toOpen = new WeakMap<Editor, number>();

/** Opens the date chip about to be inserted at `pos` once it shows. */
export function markDateToOpen(editor: Editor, pos: number): void {
    toOpen.set(editor, pos);
}

/** Whether the chip at `pos` was just inserted (and is opened, once). */
export function takeDateToOpen(
    editor: Editor,
    pos: number | undefined,
): boolean {
    if (pos === undefined || toOpen.get(editor) !== pos) return false;
    toOpen.delete(editor);
    return true;
}
