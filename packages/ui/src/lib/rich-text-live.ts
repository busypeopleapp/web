import { BLOCK_ID_ATTR } from '@busypeople/ui/lib/rich-text-extensions';

import {
    Fragment,
    type Node as ProseMirrorNode,
    Slice,
} from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';

/** A block's id, kept from one save to the next. */
const idOf = (node: ProseMirrorNode): null | string =>
    (node.attrs[BLOCK_ID_ATTR] as null | string | undefined) ?? null;

/** Where each child of a node starts, and where the last one ends. */
function starts(node: ProseMirrorNode): number[] {
    const at: number[] = [];
    node.forEach((_, offset) => at.push(offset));
    return [...at, node.content.size];
}

/** A node's children from one to another (not included). */
function between(node: ProseMirrorNode, from: number, to: number): Fragment {
    const nodes: ProseMirrorNode[] = [];
    for (let i = from; i < to; i++) nodes.push(node.child(i));
    return Fragment.from(nodes);
}

/** Changes a block at `pos` into `next`: only the part that differs. */
function replaceBlock(
    tr: Transaction,
    pos: number,
    before: ProseMirrorNode,
    next: ProseMirrorNode,
): void {
    if (before.eq(next)) return;
    if (!before.sameMarkup(next)) {
        tr.replaceWith(pos, pos + before.nodeSize, next);
        return;
    }
    const inside = pos + 1;
    const start = before.content.findDiffStart(next.content);
    const end = before.content.findDiffEnd(next.content);
    if (start === null || !end) return;
    // The same text around a change matches from both sides ("aa" to "a").
    const overlap = Math.max(0, start - Math.min(end.a, end.b));
    tr.replace(
        inside + start,
        inside + end.a + overlap,
        next.slice(start, end.b + overlap),
    );
}

/**
 * Turns the document of a transaction into `next`, touching only what
 * differs: blocks are matched by their ids, so whoever reads the others
 * keeps their place and their selection.
 */
export function replaceInPlace(
    tr: Transaction,
    next: ProseMirrorNode,
): Transaction {
    const before = tr.doc;
    const places = new Map<string, number>();
    next.forEach((node, _, index) => {
        const id = idOf(node);
        if (id) places.set(id, index);
    });
    // The blocks in both, in the same order; one moved counts as gone and
    // new.
    const same: [number, number][] = [];
    before.forEach((node, _, index) => {
        const id = idOf(node);
        const place = id ? places.get(id) : undefined;
        if (place !== undefined && place > (same.at(-1)?.[1] ?? -1)) {
            same.push([index, place]);
        }
    });
    const at = starts(before);
    // From the end: what comes before keeps its position.
    let [oldEnd, newEnd] = [before.childCount, next.childCount];
    for (const [oldIndex, newIndex] of [
        ...same.reverse(),
        [-1, -1] as [number, number],
    ]) {
        const gone = between(before, oldIndex + 1, oldEnd);
        const come = between(next, newIndex + 1, newEnd);
        if (!gone.eq(come)) {
            tr.replace(at[oldIndex + 1]!, at[oldEnd]!, new Slice(come, 0, 0));
        }
        if (oldIndex >= 0) {
            replaceBlock(
                tr,
                at[oldIndex]!,
                before.child(oldIndex),
                next.child(newIndex),
            );
        }
        [oldEnd, newEnd] = [oldIndex, newIndex];
    }
    return tr;
}

/** The nearest ancestor that scrolls; else the page itself. */
function scrollerOf(element: HTMLElement): Element {
    for (let el = element.parentElement; el; el = el.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
    }
    return document.scrollingElement ?? document.documentElement;
}

/**
 * Runs a change of an element's content, the block being read staying
 * where it is on the screen: browsers do it on their own, but for those
 * without scroll anchoring.
 */
export function keepingScroll(element: HTMLElement, change: () => void): void {
    if (CSS.supports('overflow-anchor', 'auto')) {
        change();
        return;
    }
    const scroller = scrollerOf(element);
    const top = Math.max(0, scroller.getBoundingClientRect().top);
    const anchor = [...element.children].find(
        (el) => el.getBoundingClientRect().bottom > top,
    );
    const was = anchor?.getBoundingClientRect().top;
    change();
    if (was === undefined || !anchor?.isConnected) return;
    scroller.scrollTop += anchor.getBoundingClientRect().top - was;
}
