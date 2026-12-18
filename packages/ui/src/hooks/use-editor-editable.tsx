import { useEffect, useState } from 'react';

import { isCommentOnly } from '@busypeople/ui/lib/rich-text-comments';

import type { Editor } from '@tiptap/core';

/** Whether its content may be changed: editable, not commenting only. */
const contentEditable = (editor: Editor) =>
    editor.isEditable && !isCommentOnly(editor);

/**
 * Whether the editor's content is editable now (not for a commenter, who
 * only comments): node views aren't drawn again when the editor switches
 * between read-only and editable, so they follow it with this.
 */
export default function useEditorEditable(editor: Editor): boolean {
    const [editable, setEditable] = useState(() => contentEditable(editor));

    useEffect(() => {
        const update = () => setEditable(contentEditable(editor));
        update();
        editor.on('update', update);
        return () => {
            editor.off('update', update);
        };
    }, [editor]);

    return editable;
}
