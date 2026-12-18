import { useEffect, useRef, useState } from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import { startBlockDrag } from '@busypeople/ui/lib/rich-text-block-drag';
import { cn } from '@busypeople/ui/lib/utils';

import type { Editor } from '@tiptap/core';
import { GripVertical, History, MessageSquarePlus, Trash2 } from 'lucide-react';

/** The block under the pointer: where it starts, where to draw the handle. */
interface IHovered {
    pos: number;
    top: number;
}

/**
 * The top-level block at a point of the editor: its start, or null between
 * blocks or outside.
 */
function blockAt(editor: Editor, x: number, y: number): null | number {
    const { view } = editor;
    const found = view.posAtCoords({ left: x, top: y });
    if (!found) return null;
    const $pos = view.state.doc.resolve(found.pos);
    if ($pos.depth >= 1) return $pos.before(1);
    // A block of its own (a diagram, a widget…): the node it's inside.
    if (found.inside >= 0) {
        const $inside = view.state.doc.resolve(found.inside);
        return $inside.depth === 0 ? found.inside : $inside.before(1);
    }
    return null;
}

/**
 * The handle on the left of the block under the pointer, while editing (as
 * in Notion): a grip to drag the block elsewhere, a button to delete it,
 * and one to comment it. A commenter (`commentsOnly`) gets the comment
 * button only. Only top-level blocks have one.
 */
export function BlockHandle({
    commentsOnly = false,
    editor,
    onComment,
    onHistory,
}: {
    /** Commenting only: no moving nor deleting, even read-only. */
    commentsOnly?: boolean;
    editor: Editor;
    /** Opens a thread on the block (its start). */
    onComment?: (pos: number) => void;
    /** Shows the block's edits (its start). */
    onHistory?: (pos: number) => void;
}) {
    const { __ } = useI18N();
    const [hovered, setHovered] = useState<IHovered | null>(null);
    const handle = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const dom = editor.view.dom;
        const wrapper = dom.closest<HTMLElement>(
            '[data-slot="rich-text-editor"]',
        );
        if (!wrapper) return;
        const onMove = (event: MouseEvent) => {
            if (!editor.isEditable && !commentsOnly) return;
            // Over the handle itself: it stays.
            if (handle.current?.contains(event.target as Node)) return;
            const content = dom.getBoundingClientRect();
            // The left margin counts: the pointer goes there for the handle.
            const pos = blockAt(
                editor,
                Math.max(event.clientX, content.left + 16),
                event.clientY,
            );
            const node = pos === null ? null : editor.view.nodeDOM(pos);
            if (pos === null || !(node instanceof HTMLElement)) {
                setHovered(null);
                return;
            }
            const rect = node.getBoundingClientRect();
            const box = wrapper.getBoundingClientRect();
            setHovered((current) =>
                current?.pos === pos && current.top === rect.top - box.top
                    ? current
                    : { pos, top: rect.top - box.top },
            );
        };
        const onLeave = (event: MouseEvent) => {
            if (handle.current?.contains(event.relatedTarget as Node)) return;
            setHovered(null);
        };
        wrapper.addEventListener('mousemove', onMove);
        wrapper.addEventListener('mouseleave', onLeave);
        // The document changed under it: placed again on the next move.
        const reset = () => setHovered(null);
        editor.on('update', reset);
        return () => {
            wrapper.removeEventListener('mousemove', onMove);
            wrapper.removeEventListener('mouseleave', onLeave);
            editor.off('update', reset);
        };
    }, [commentsOnly, editor]);

    if (!hovered || (!editor.isEditable && !commentsOnly)) return null;
    const node = editor.state.doc.nodeAt(hovered.pos);
    if (!node) return null;

    const onDragStart = (event: React.DragEvent) =>
        startBlockDrag(editor.view, hovered.pos, event.dataTransfer);

    const remove = () => {
        editor
            .chain()
            .focus()
            .deleteRange({ from: hovered.pos, to: hovered.pos + node.nodeSize })
            .run();
        setHovered(null);
    };

    const button = cn(
        'cursor-pointer',
        'flex',
        'hover:bg-muted',
        'hover:text-foreground',
        'items-center',
        'justify-center',
        'rounded-sm',
        'size-5',
        'text-muted-foreground',
    );
    return (
        <div
            className={cn(
                'absolute',
                'flex',
                'gap-0.5',
                'items-center',
                'pr-1',
                'right-full',
                'z-20',
            )}
            contentEditable={false}
            data-slot="rich-text-editor-block-handle"
            ref={handle}
            style={{ top: hovered.top + 2 }}
        >
            {onHistory && (
                <button
                    aria-label={__('See the edits')}
                    className={button}
                    title={__('See the edits')}
                    type="button"
                    onClick={() => {
                        onHistory(hovered.pos);
                        setHovered(null);
                    }}
                >
                    <History className={cn('size-3.5')} />
                </button>
            )}
            {onComment && (
                <button
                    aria-label={__('Comment the block')}
                    className={button}
                    title={__('Comment the block')}
                    type="button"
                    onClick={() => {
                        onComment(hovered.pos);
                        setHovered(null);
                    }}
                >
                    <MessageSquarePlus className={cn('size-3.5')} />
                </button>
            )}
            {!commentsOnly && (
                <>
                    <button
                        aria-label={__('Delete the block')}
                        className={button}
                        title={__('Delete the block')}
                        type="button"
                        onClick={remove}
                    >
                        <Trash2 className={cn('size-3.5')} />
                    </button>
                    <div
                        aria-label={__('Drag to move the block')}
                        className={cn(button, 'cursor-grab')}
                        draggable
                        role="img"
                        title={__('Drag to move the block')}
                        onDragEnd={() => setHovered(null)}
                        onDragStart={onDragStart}
                    >
                        <GripVertical className={cn('size-3.5')} />
                    </div>
                </>
            )}
        </div>
    );
}
