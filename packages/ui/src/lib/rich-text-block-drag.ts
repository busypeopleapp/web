import { NodeSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

/**
 * Starts dragging the block at `pos` as the editor drags a selected block:
 * on drop, ProseMirror moves it there.
 */
export function startBlockDrag(
    view: EditorView,
    pos: number,
    data: DataTransfer,
): void {
    view.dispatch(
        view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)),
    );
    const slice = view.state.selection.content();
    const { dom, text } = view.serializeForClipboard(slice);
    data.clearData();
    data.setData('text/html', dom.innerHTML);
    data.setData('text/plain', text);
    data.effectAllowed = 'move';
    const block = view.nodeDOM(pos);
    if (block instanceof HTMLElement) data.setDragImage(block, 0, 0);
    view.dragging = { move: true, slice };
}
