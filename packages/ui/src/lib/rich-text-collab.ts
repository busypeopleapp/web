import { cn } from '@busypeople/ui/lib/utils';

import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { collab } from 'prosemirror-collab';

/** Another person's cursor in the document. */
export interface IRemoteCursor {
    anchor: number;
    clientId: string;
    color: string;
    head: number;
    /** Shown over the caret, as on their avatar. */
    initials: string;
    name: string;
}

const REMOTE_CURSORS_KEY = new PluginKey<DecorationSet>('remoteCursors');

/** Whether a transaction came from the server (others' steps, or ours confirmed). */
export function isRemoteTransaction(tr: Transaction): boolean {
    return !!tr.getMeta('collab$');
}

/** A caret, with the person's name over it. */
function caret(cursor: IRemoteCursor): HTMLElement {
    const el = document.createElement('span');
    el.className = cn(
        'align-text-bottom',
        'border-l-2',
        'inline-block',
        'mx-0.5',
        'pointer-events-none',
        'relative',
    );
    el.style.borderColor = cursor.color;
    // A line's height (set here: not every class reaches the stylesheet).
    el.style.height = '1.2em';
    el.dataset.slot = 'remote-cursor';
    const label = document.createElement('span');
    label.className = cn(
        '-left-0.5',
        'absolute',
        'font-medium',
        'leading-4',
        'px-1',
        'rounded-sm',
        'select-none',
        'text-[10px]',
        'text-white',
        'whitespace-nowrap',
    );
    label.style.backgroundColor = cursor.color;
    // Their initials; the whole name on hover.
    label.title = cursor.name;
    label.style.pointerEvents = 'auto';
    // Over the caret, a little above the line: never on the text.
    label.style.bottom = 'calc(100% + 2px)';
    // As on their avatar, once known (a name's start may be a civility).
    label.textContent = cursor.initials;
    if (!cursor.initials) label.style.display = 'none';
    el.appendChild(label);
    return el;
}

/** A cursor's caret and selection, kept inside the document. */
function cursorDecorations(
    cursor: IRemoteCursor,
    doc: ProseMirrorNode,
): Decoration[] {
    const size = doc.content.size;
    const clamp = (n: number) => Math.max(0, Math.min(Math.round(n), size));
    const head = clamp(cursor.head);
    const anchor = clamp(cursor.anchor);
    const from = Math.min(head, anchor);
    const to = Math.max(head, anchor);
    const decorations = [
        Decoration.widget(head, () => caret(cursor), {
            key: `${cursor.clientId}:${cursor.color}:${cursor.name}`,
            side: 1,
        }),
    ];
    if (from < to) {
        decorations.push(
            Decoration.inline(from, to, {
                style: `background-color: ${cursor.color}33`,
            }),
        );
    }
    return decorations;
}

/** Draws the others' cursors, moved along with the document's changes. */
function remoteCursors(): Plugin<DecorationSet> {
    return new Plugin<DecorationSet>({
        key: REMOTE_CURSORS_KEY,
        props: {
            decorations: (state) => REMOTE_CURSORS_KEY.getState(state),
        },
        state: {
            apply: (tr, set, _old, state) => {
                const cursors = tr.getMeta(REMOTE_CURSORS_KEY) as
                    IRemoteCursor[] | undefined;
                if (cursors) {
                    return DecorationSet.create(
                        state.doc,
                        cursors.flatMap((c) => cursorDecorations(c, state.doc)),
                    );
                }
                return set.map(tr.mapping, tr.doc);
            },
            init: () => DecorationSet.empty,
        },
    });
}

/** Shows the others' cursors (replacing those shown). */
export function showRemoteCursors(
    view: EditorView,
    cursors: IRemoteCursor[],
): void {
    view.dispatch(
        view.state.tr
            .setMeta(REMOTE_CURSORS_KEY, cursors)
            .setMeta('addToHistory', false),
    );
}

/**
 * Co-editing (prosemirror-collab, central authority): the document's
 * steps are counted from `version`, this tab's are tagged `clientID`; and
 * the others' cursors.
 */
export const Collab = Extension.create<{
    clientID: string;
    /** The document co-edited (its blocks' views read it). */
    documentId: string;
    version: number;
}>({
    addOptions() {
        return { clientID: '', documentId: '', version: 0 };
    },
    addProseMirrorPlugins() {
        return [
            collab({
                clientID: this.options.clientID,
                version: this.options.version,
            }),
            remoteCursors(),
        ];
    },
    name: 'collab',
});

/** The document an editor co-edits, when it does. */
export function collabDocument(editor: {
    extensionManager: { extensions: { name: string; options: unknown }[] };
}): null | string {
    const options = editor.extensionManager.extensions.find(
        (e) => e.name === 'collab',
    )?.options as undefined | { documentId?: string };
    return options?.documentId || null;
}
