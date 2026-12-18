import { isRemoteTransaction } from '@busypeople/ui/lib/rich-text-collab';

import { type Editor, Extension, Mark } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { AddMarkStep, RemoveMarkStep } from '@tiptap/pm/transform';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

/** What the host page does with comment threads. */
export interface IRichTextComments {
    /** The thread shown in the panel, marked more. */
    active: null | string;
    /** Given the editor's ways to show threads (null once it's gone). */
    bind?: (view: ICommentsView | null) => void;
    /** What a commented block's badge says (to screen readers, on hover). */
    blockBadgeLabel?: string;
    /**
     * Open threads on whole blocks, by any id their block had (the editor
     * may hold an older one): a badge on the block opens them.
     */
    blocks?: ReadonlyMap<string, readonly string[]>;
    /** A thread's text was clicked: show it. */
    onOpen: (thread: string) => void;
    /** "Comment" on selected text: open a thread on it. */
    onStart?: (anchor: ICommentAnchor) => void;
    /** "Comment" on a whole block (its handle): open a thread on it. */
    onStartBlock?: (block: ICommentBlock) => void;
    /** Threads still open: their text is marked (not resolved ones). */
    open: ReadonlySet<string>;
}

/** Selected text a thread is being opened on. */
export interface ICommentAnchor {
    /** Puts the thread's mark on the text (wherever it moved since). */
    apply: (thread: string) => void;
    /** The top-level block holding it (its `busypeople.id`). */
    block: null | string;
    /** Given up: the text is no longer followed. */
    cancel: () => void;
    /** The text itself. */
    quote: string;
}

/** What the page asks the editor about threads. */
export interface ICommentsView {
    /** What a block is (under any of its ids): its node type, its title. */
    block: (
        ids: readonly string[],
    ) => null | { title: null | string; type: string };
    /** Scrolls to a thread's text, or to a block (under any of its ids). */
    reveal: (target: { blockIds?: readonly string[]; thread?: string }) => void;
}

/** The editor's ways to show threads. */
export function commentsView(editor: Editor): ICommentsView {
    const blockAt = (ids: readonly string[]) => {
        let found: null | { node: ProseMirrorNode; pos: number } = null;
        editor.state.doc.forEach((node, offset) => {
            const id = node.attrs['busypeople.id'] as null | string;
            if (!found && id && ids.includes(id)) found = { node, pos: offset };
        });
        return found as null | { node: ProseMirrorNode; pos: number };
    };
    const threadAt = (thread: string): null | number => {
        let found: null | number = null;
        editor.state.doc.descendants((node, pos) => {
            if (found !== null) return false;
            if (
                node.isText &&
                node.marks.some(
                    (m) =>
                        m.type.name === 'comment' && m.attrs.thread === thread,
                )
            ) {
                found = pos;
            }
            return found === null;
        });
        return found;
    };
    return {
        block: (ids) => {
            const found = blockAt(ids);
            if (!found) return null;
            const title = found.node.attrs.title as null | string | undefined;
            return { title: title?.trim() || null, type: found.node.type.name };
        },
        reveal: ({ blockIds, thread }) => {
            if (editor.isDestroyed) return;
            const { view } = editor;
            let el: Element | null = null;
            if (thread) {
                const pos = threadAt(thread);
                if (pos !== null) {
                    const at = view.domAtPos(pos + 1);
                    el =
                        at.node instanceof Element
                            ? at.node
                            : at.node.parentElement;
                }
            }
            if (!el && blockIds?.length) {
                const found = blockAt(blockIds);
                const dom = found ? view.nodeDOM(found.pos) : null;
                el = dom instanceof Element ? dom : null;
            }
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        },
    };
}

/** A whole block a thread is being opened on. */
export interface ICommentBlock {
    /** Its `busypeople.id`. */
    id: string;
    /** What it is, to show: its title, its text, or its kind. */
    label: string;
}

const COMMENTS_KEY = new PluginKey<DecorationSet>('commentThreads');

/** A badge over a commented block: its threads' count, opening the first. */
function blockBadge(
    threads: readonly string[],
    open: (thread: string) => void,
    label: string,
): HTMLElement {
    const holder = document.createElement('div');
    holder.style.cssText = 'position: relative; height: 0;';
    holder.contentEditable = 'false';
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.dataset.slot = 'comment-block-badge';
    badge.setAttribute('aria-label', label);
    badge.title = label;
    badge.style.cssText = [
        'position: absolute',
        'right: -2rem',
        'top: 0.25rem',
        'display: flex',
        'align-items: center',
        'gap: 2px',
        'padding: 1px 5px',
        'border-radius: 9999px',
        'font-size: 11px',
        'line-height: 16px',
        'color: rgb(120 53 15)',
        'background: rgb(251 191 36 / 0.85)',
        'cursor: pointer',
    ].join('; ');
    badge.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
    if (threads.length > 1) badge.append(String(threads.length));
    badge.addEventListener('mousedown', (e) => e.preventDefault());
    badge.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        open(threads[0]);
    });
    holder.append(badge);
    return holder;
}

/** The longest quote the server keeps. */
const QUOTE_MAX = 1000;

/** The thread of a comment mark under a DOM element, if any. */
function threadAt(target: EventTarget | null): null | string {
    const el = (target as HTMLElement | null)?.closest?.(
        '[data-comment-thread]',
    );
    return el?.getAttribute('data-comment-thread') ?? null;
}

/** The marks of open threads, the active one more. */
function threadDecorations(
    doc: Parameters<typeof DecorationSet.create>[0],
    comments: IRichTextComments | null,
): DecorationSet {
    if (!comments) return DecorationSet.empty;
    const decorations: Decoration[] = [];
    doc.descendants((node, pos) => {
        if (!node.isText) return true;
        for (const mark of node.marks) {
            if (mark.type.name !== 'comment') continue;
            const thread = mark.attrs.thread as null | string;
            if (!thread || !comments.open.has(thread)) continue;
            const active = thread === comments.active;
            // Inline styles: classes from here don't all reach the
            // stylesheet.
            decorations.push(
                Decoration.inline(pos, pos + node.nodeSize, {
                    class: 'comment-thread',
                    'data-active-thread': active ? 'true' : undefined,
                    style: [
                        `background-color: ${active ? 'rgb(251 191 36 / 0.45)' : 'rgb(251 191 36 / 0.22)'}`,
                        'border-bottom: 2px solid rgb(251 191 36)',
                        'border-radius: 2px',
                        'cursor: pointer',
                    ].join('; '),
                }),
            );
        }
        return false;
    });
    // Whole blocks with open threads: outlined, a badge opening them.
    if (comments.blocks?.size) {
        doc.forEach((node, offset) => {
            const id = node.attrs['busypeople.id'] as null | string;
            const threads = id ? comments.blocks?.get(id) : undefined;
            if (!threads?.length) return;
            const active = threads.includes(comments.active ?? '');
            decorations.push(
                Decoration.node(offset, offset + node.nodeSize, {
                    style: [
                        `outline: 2px solid rgb(251 191 36 / ${active ? '0.9' : '0.45'})`,
                        'outline-offset: 2px',
                        'border-radius: 4px',
                    ].join('; '),
                }),
                Decoration.widget(
                    offset,
                    () =>
                        blockBadge(
                            threads,
                            comments.onOpen,
                            comments.blockBadgeLabel ?? '',
                        ),
                    {
                        key: `comment-block:${id}:${threads.join(',')}`,
                        side: -1,
                        stopEvent: () => true,
                    },
                ),
            );
        });
    }
    return DecorationSet.create(doc, decorations);
}

/**
 * The `comment` mark (pages only): the text a thread is about, named by
 * `thread`. Marked while the thread is open (more when it's shown); a
 * click on it shows its thread.
 */
export const CommentMark = Mark.create<{
    getComments: () => IRichTextComments | null;
}>({
    addAttributes() {
        return {
            thread: {
                default: null,
                parseHTML: (el) => el.getAttribute('data-comment-thread'),
                renderHTML: (attrs) =>
                    attrs.thread
                        ? { 'data-comment-thread': attrs.thread as string }
                        : {},
            },
        };
    },
    addOptions() {
        return { getComments: () => null };
    },
    addProseMirrorPlugins() {
        const getComments = this.options.getComments;
        return [
            new Plugin<DecorationSet>({
                key: COMMENTS_KEY,
                props: {
                    decorations: (state) => COMMENTS_KEY.getState(state),
                    handleClick: (_view, _pos, event) => {
                        const thread = threadAt(event.target);
                        const comments = getComments();
                        if (thread && comments?.open.has(thread)) {
                            comments.onOpen(thread);
                        }
                        // The caret goes there too.
                        return false;
                    },
                },
                state: {
                    apply: (tr, set, _old, state) =>
                        tr.docChanged || tr.getMeta(COMMENTS_KEY)
                            ? threadDecorations(state.doc, getComments())
                            : set,
                    init: (_config, state) =>
                        threadDecorations(state.doc, getComments()),
                },
            }),
        ];
    },
    // Typing at its edge doesn't extend a thread's text.
    inclusive: false,
    name: 'comment',
    parseHTML() {
        return [{ tag: 'span[data-comment-thread]' }];
    },
    renderHTML({ HTMLAttributes }) {
        return ['span', HTMLAttributes, 0];
    },
});

/** Marks the threads again (which are open, which is shown changed). */
export function redrawComments(editor: Editor): void {
    if (editor.isDestroyed) return;
    editor.view.dispatch(
        editor.state.tr
            .setMeta(COMMENTS_KEY, true)
            .setMeta('addToHistory', false),
    );
}

/**
 * The selected text, to open a thread on: followed while the comment is
 * written (the text may move with others' changes), then marked.
 */
export function commentAnchor(editor: Editor): ICommentAnchor | null {
    const { $from, from, to } = editor.state.selection;
    if (from === to) return null;
    const quote = editor.state.doc
        .textBetween(from, to, ' ')
        .trim()
        .slice(0, QUOTE_MAX);
    if (!quote) return null;
    const top = $from.depth > 0 ? $from.node(1) : null;
    const block = (top?.attrs['busypeople.id'] as null | string) ?? null;
    let range = { from, to };
    const follow = ({
        transaction,
    }: {
        transaction: {
            docChanged: boolean;
            mapping: { map: (p: number, a?: number) => number };
        };
    }) => {
        if (!transaction.docChanged) return;
        range = {
            from: transaction.mapping.map(range.from, 1),
            to: transaction.mapping.map(range.to, -1),
        };
    };
    editor.on('transaction', follow);
    const stop = () => editor.off('transaction', follow);
    return {
        apply: (thread) => {
            stop();
            const mark = editor.schema.marks.comment;
            if (!mark || editor.isDestroyed || range.from >= range.to) return;
            editor.view.dispatch(
                editor.state.tr.addMark(
                    range.from,
                    range.to,
                    mark.create({ thread }),
                ),
            );
        },
        block,
        cancel: stop,
        quote,
    };
}

const COMMENT_ONLY_KEY = new PluginKey('commentOnly');

/** Keys that move or copy, never change the text. */
const READING_KEYS = new Set([
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'End',
    'Escape',
    'Home',
    'PageDown',
    'PageUp',
    'Shift',
    'Tab',
]);

/**
 * For commenters (who can't edit): text selected and commented, nothing
 * else changed. Changes that aren't a `comment` mark added or removed are
 * refused (the server would refuse them too), keys and pastes that would
 * change the text are held back. The others' changes come in as usual.
 */
export const CommentOnly = Extension.create<{ getOnly: () => boolean }>({
    addOptions() {
        return { getOnly: () => false };
    },
    addProseMirrorPlugins() {
        const only = this.options.getOnly;
        return [
            new Plugin({
                filterTransaction: (tr) =>
                    !only() ||
                    !tr.docChanged ||
                    isRemoteTransaction(tr) ||
                    tr.steps.every(
                        (step) =>
                            (step instanceof AddMarkStep ||
                                step instanceof RemoveMarkStep) &&
                            step.mark.type.name === 'comment',
                    ),
                key: COMMENT_ONLY_KEY,
                props: {
                    handleDOMEvents: {
                        cut: (_view, event) => {
                            if (!only()) return false;
                            event.preventDefault();
                            return true;
                        },
                    },
                    handleDrop: () => only(),
                    handleKeyDown: (_view, event) =>
                        only() &&
                        !READING_KEYS.has(event.key) &&
                        // Copy, select all…: with a modifier, no text typed.
                        !(event.metaKey || event.ctrlKey) &&
                        !event.altKey,
                    handlePaste: () => only(),
                    handleTextInput: () => only(),
                },
            }),
        ];
    },
    name: 'commentOnly',
});

/**
 * Whether the editor is for commenting only (a commenter's): its blocks
 * show no editing (dates, check boxes, edit buttons).
 */
export function isCommentOnly(editor: {
    extensionManager: { extensions: { name: string; options: unknown }[] };
}): boolean {
    const options = editor.extensionManager.extensions.find(
        (e) => e.name === 'commentOnly',
    )?.options as undefined | { getOnly?: () => boolean };
    return options?.getOnly?.() ?? false;
}
