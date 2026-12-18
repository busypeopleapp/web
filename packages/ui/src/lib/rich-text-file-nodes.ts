import { getServiceError } from '@busypeople/lib/error/service.error';
import { random as randomId } from '@busypeople/lib/strings/id';
import {
    AttachmentView,
    ImageView,
} from '@busypeople/ui/components/rich-text-editor-file-views';
import {
    FILE_ATTR,
    fileIdAttribute,
    type IFileNodeOptions,
    INLINE_IMAGE_TYPES,
    type IRichTextEditorFiles,
    type IRichTextEditorUploadedFile,
    numberAttribute,
    primeContentURL,
    RichTextEditorUploadError,
} from '@busypeople/ui/lib/rich-text-files';
import { cn } from '@busypeople/ui/lib/utils';

import { Extension, Node } from '@tiptap/core';
import type { NodeType, Node as PMNode, Schema } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { ReactNodeViewRenderer } from '@tiptap/react';

/**
 * Inline image backed by a file of the workspace.
 */
const ImageNode = Node.create<IFileNodeOptions>({
    addAttributes() {
        return {
            alt: { default: null },
            /**
             * Width the image is displayed at in this document, in pixels,
             * or `null` for its original width. Resizing only changes the
             * document: the file and its stored dimensions stay the same.
             */
            displayWidth: {
                ...numberAttribute('data-display-width'),
                renderHTML: (attributes: Record<string, unknown>) =>
                    typeof attributes.displayWidth === 'number'
                        ? {
                              'data-display-width': String(
                                  attributes.displayWidth,
                              ),
                          }
                        : {},
            },
            [FILE_ATTR]: fileIdAttribute,
            height: numberAttribute('height'),
            title: { default: null },
            width: numberAttribute('width'),
        };
    },
    addNodeView() {
        return ReactNodeViewRenderer(ImageView);
    },
    addOptions() {
        return { getFiles: () => null };
    },
    atom: true,
    draggable: true,
    group: 'block',
    name: 'image',
    parseHTML() {
        return [{ tag: 'img[data-busypeople-file]' }];
    },
    renderHTML({ HTMLAttributes }) {
        return ['img', HTMLAttributes];
    },
});

/**
 * Downloadable file of the workspace, of any media type.
 */
const AttachmentNode = Node.create<IFileNodeOptions>({
    addAttributes() {
        return {
            [FILE_ATTR]: fileIdAttribute,
            mimeType: {
                default: null,
                parseHTML: (element: HTMLElement) =>
                    element.getAttribute('data-mime-type'),
                renderHTML: (attributes: Record<string, unknown>) =>
                    attributes.mimeType
                        ? { 'data-mime-type': attributes.mimeType }
                        : {},
            },
            name: {
                default: null,
                parseHTML: (element: HTMLElement) =>
                    element.getAttribute('data-name'),
                renderHTML: (attributes: Record<string, unknown>) =>
                    attributes.name ? { 'data-name': attributes.name } : {},
            },
            size: {
                ...numberAttribute('data-size'),
                renderHTML: (attributes: Record<string, unknown>) =>
                    typeof attributes.size === 'number'
                        ? { 'data-size': String(attributes.size) }
                        : {},
            },
        };
    },
    addNodeView() {
        return ReactNodeViewRenderer(AttachmentView);
    },
    addOptions() {
        return { getFiles: () => null };
    },
    atom: true,
    draggable: true,
    group: 'block',
    name: 'attachment',
    parseHTML() {
        return [{ tag: 'div[data-busypeople-attachment]' }];
    },
    renderHTML({ HTMLAttributes, node }) {
        return [
            'div',
            { ...HTMLAttributes, 'data-busypeople-attachment': '' },
            (node.attrs.name as string | null) ?? '',
        ];
    },
});

const UPLOAD_PLUGIN_KEY = new PluginKey<DecorationSet>('fileUpload');

interface IUploadMeta {
    add?: { element: HTMLElement; id: string; pos: number };
    remove?: string;
}

/**
 * Shows a placeholder where each in-flight upload will be inserted. The
 * placeholders are decorations, so a document saved mid-upload never
 * references a file that is not ready yet.
 */
const FileUpload = Extension.create({
    addProseMirrorPlugins() {
        return [
            new Plugin<DecorationSet>({
                key: UPLOAD_PLUGIN_KEY,
                props: {
                    decorations: (state) => UPLOAD_PLUGIN_KEY.getState(state),
                },
                state: {
                    apply: (tr, set) => {
                        let next = set.map(tr.mapping, tr.doc);
                        const meta = tr.getMeta(UPLOAD_PLUGIN_KEY) as
                            IUploadMeta | undefined;
                        if (meta?.add) {
                            next = next.add(tr.doc, [
                                Decoration.widget(
                                    meta.add.pos,
                                    meta.add.element,
                                    { id: meta.add.id, side: 1 },
                                ),
                            ]);
                        }
                        if (meta?.remove) {
                            const id = meta.remove;
                            next = next.remove(
                                next.find(
                                    undefined,
                                    undefined,
                                    (spec) => spec.id === id,
                                ),
                            );
                        }
                        return next;
                    },
                    init: () => DecorationSet.empty,
                },
            }),
        ];
    },
    name: 'fileUpload',
});

function placeholderPos(state: EditorState, id: string): number | null {
    const found = UPLOAD_PLUGIN_KEY.getState(state)?.find(
        undefined,
        undefined,
        (spec) => spec.id === id,
    );
    return found?.length ? found[0].from : null;
}

/**
 * The position closest to `pos` where a file block may go, at any depth
 * (in a callout, a column, a list item, a cell…): before the block `pos`
 * is in when at its very start, after it otherwise; further out where that
 * block's parent can't hold a file (a toggle's summary…).
 */
function blockPos(doc: PMNode, pos: number, type: NodeType): number {
    const $pos = doc.resolve(Math.max(0, Math.min(pos, doc.content.size)));
    // Between blocks already (a placeholder's spot): kept.
    if ($pos.parent.canReplaceWith($pos.index(), $pos.index(), type)) {
        return $pos.pos;
    }
    for (let depth = $pos.depth; depth > 0; depth--) {
        const at =
            $pos.pos === $pos.start(depth)
                ? $pos.before(depth)
                : $pos.after(depth);
        const $at = doc.resolve(at);
        if ($at.parent.canReplaceWith($at.index(), $at.index(), type)) {
            return at;
        }
    }
    return $pos.depth === 0 ? $pos.pos : $pos.after(1);
}

function isInlineImage(file: IRichTextEditorUploadedFile): boolean {
    return (
        INLINE_IMAGE_TYPES.has(file.mimeType.toLowerCase()) &&
        !!file.width &&
        !!file.height
    );
}

/** The node of an uploaded file; null when the document can't hold it. */
function fileNode(
    schema: Schema,
    file: IRichTextEditorUploadedFile,
): null | PMNode {
    if (isInlineImage(file) && schema.nodes.image) {
        return schema.nodes.image.create({
            alt: file.name,
            [FILE_ATTR]: file.id,
            height: file.height,
            width: file.width,
        });
    }
    if (!schema.nodes.attachment) return null;
    return schema.nodes.attachment.create({
        [FILE_ATTR]: file.id,
        mimeType: file.mimeType,
        name: file.name,
        size: file.size,
    });
}

function createPlaceholder(label: string) {
    const element = document.createElement('div');
    element.className = cn(
        'border',
        'border-dashed',
        'border-input',
        'flex',
        'flex-col',
        'gap-1.5',
        'my-2',
        'px-3',
        'py-2',
        'rounded-md',
        'text-muted-foreground',
        'text-xs',
    );
    element.contentEditable = 'false';
    element.dataset.slot = 'rich-text-editor-upload';

    const text = document.createElement('span');
    text.className = cn('truncate');
    text.textContent = label;

    const track = document.createElement('div');
    track.className = cn('bg-muted', 'h-1', 'overflow-hidden', 'rounded-full');
    const bar = document.createElement('div');
    bar.className = cn('bg-primary', 'h-full', 'transition-[width]');
    bar.style.width = '0%';
    track.append(bar);

    element.append(text, track);
    return { bar, element };
}

interface IUploadFilesParams {
    files: File[];
    /**
     * Placeholder label of a file being uploaded.
     */
    label: (file: File) => string;
    onDone: () => void;
    onError: (file: File, error: unknown) => void;
    onStart: () => void;
    /**
     * Document position the files are inserted at, moved to the closest
     * top-level position.
     */
    pos: number;
    storage: IRichTextEditorFiles;
    /** Why a file is left out: only images go in this document. */
    unsupported: string;
    view: EditorView;
}

/**
 * Uploads files and inserts each one in the document once it is ready.
 */
function uploadFiles({
    files,
    label,
    onDone,
    onError,
    onStart,
    pos,
    storage,
    unsupported,
    view,
}: IUploadFilesParams) {
    // Images and attachments go to the same places.
    const at = blockPos(
        view.state.doc,
        pos,
        view.state.schema.nodes.image ?? view.state.schema.nodes.attachment,
    );

    for (const file of files) {
        const id = randomId().str;
        const { bar, element } = createPlaceholder(label(file));
        const meta: IUploadMeta = { add: { element, id, pos: at } };
        view.dispatch(view.state.tr.setMeta(UPLOAD_PLUGIN_KEY, meta));
        onStart();

        storage
            .upload(file, (ratio) => {
                bar.style.width = `${Math.round(ratio * 100)}%`;
            })
            .then((uploaded) => {
                if (view.isDestroyed) return;
                const target = placeholderPos(view.state, id);
                const removeMeta: IUploadMeta = { remove: id };
                const tr = view.state.tr.setMeta(UPLOAD_PLUGIN_KEY, removeMeta);
                if (target !== null && view.editable) {
                    if (isInlineImage(uploaded)) {
                        primeContentURL(uploaded.id, file);
                    }
                    const node = fileNode(view.state.schema, uploaded);
                    if (node) {
                        tr.insert(blockPos(tr.doc, target, node.type), node);
                    }
                    view.dispatch(tr);
                    // Not an image, where only images go (a comment).
                    if (!node) {
                        onError(
                            file,
                            new RichTextEditorUploadError(unsupported),
                        );
                    }
                    return;
                }
                view.dispatch(tr);
            })
            .catch((error: unknown) => {
                if (!view.isDestroyed) {
                    const removeMeta: IUploadMeta = { remove: id };
                    view.dispatch(
                        view.state.tr.setMeta(UPLOAD_PLUGIN_KEY, removeMeta),
                    );
                }
                onError(file, error);
            })
            .finally(onDone);
    }
}

/**
 * Returns the message to show for a failed upload, or `null` when the
 * error carries none.
 */
function uploadErrorMessage(error: unknown): string | null {
    if (error instanceof RichTextEditorUploadError) return error.message;
    return getServiceError(error)?.message ?? null;
}

export {
    AttachmentNode,
    FileUpload,
    ImageNode,
    uploadErrorMessage,
    uploadFiles,
};
