import type { RichTextEditorValue } from '@busypeople/ui/components/rich-text-editor';

/** Whether a rich text value holds anything (text, image or file). */
export const hasContent = (doc: RichTextEditorValue): boolean => {
    if (typeof doc.text === 'string' && doc.text.trim()) return true;
    if (doc.type === 'image' || doc.type === 'attachment') return true;
    return doc.content?.some(hasContent) ?? false;
};
