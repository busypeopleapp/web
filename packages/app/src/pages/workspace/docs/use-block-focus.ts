import { useEffect } from 'react';
import { useLocation } from 'react-router';

import {
    blockSelector,
    dateFromHash,
    dateSelector,
    hashSelector,
} from '@busypeople/lib/documents/blocks';

/** How long the block may take to show up (the document loading). */
const WAIT_MS = 10_000;

/** How long the block stays tinted (the `block-focus` keyframes). */
const TINT_MS = 2_600;

/** The line of text a date is in. */
const LINE = 'p, h1, h2, h3, h4, h5, h6';

/**
 * What a hash leads to, once shown: its date's line, in its block or, when
 * that one isn't known or no longer there, anywhere; else its block. Of
 * several same dates, the first one that reminds someone.
 */
function findTarget(hash: string): HTMLElement | null {
    const selector = hashSelector(hash);
    const block = selector
        ? document.querySelector<HTMLElement>(selector)
        : null;
    const date = dateFromHash(hash);
    if (!date) return block;
    const dates = [
        ...(block ?? document).querySelectorAll<HTMLElement>(
            dateSelector(date),
        ),
    ];
    const found =
        dates.find(
            (d) =>
                d.matches('[data-mention-remind]') ||
                d.closest('[data-type="taskItem"]'),
        ) ?? dates.at(0);
    return found ? (found.closest<HTMLElement>(LINE) ?? found) : block;
}

/** A selector of an element alone, from the block it is in. */
function selectorOf(element: HTMLElement): string {
    const path: string[] = [];
    let at: Element | null = element;
    while (at && at !== document.body) {
        const own = blockSelector(at.getAttribute('data-busypeople.id') ?? '');
        if (own) return [own, ...path].join(' > ');
        const siblings: Element[] = [...(at.parentElement?.children ?? [])];
        path.unshift(`:nth-child(${siblings.indexOf(at) + 1})`);
        at = at.parentElement;
    }
    return ['body', ...path].join(' > ');
}

/**
 * Shows what the URL's hash leads to (`#block-<id>`, from a mention's
 * notification; `#todo-<task id>`, the to-do linked to a task;
 * `#block-<id>&date=<date>`, a reminder's date): once the document shows
 * it, scrolls it to the middle of the screen and tints it a moment. A block
 * no longer there is ignored: the document stays at the top.
 *
 * The tint is a style rule naming the block, not an attribute on it: the
 * editor owns its DOM and drops what it didn't render.
 */
export function useBlockFocus() {
    const { hash } = useLocation();
    useEffect(() => {
        if (!hashSelector(hash) && !dateFromHash(hash)) return;
        let style: HTMLStyleElement | undefined;
        let untint: number | undefined;
        const show = (): boolean => {
            const element = findTarget(hash);
            if (!element) return false;
            const reduced = window.matchMedia(
                '(prefers-reduced-motion: reduce)',
            ).matches;
            element.scrollIntoView({
                behavior: reduced ? 'auto' : 'smooth',
                block: 'center',
            });
            style = document.createElement('style');
            style.textContent = `${selectorOf(element)} { animation: block-focus ${TINT_MS}ms ${
                reduced ? 'steps(1, end)' : 'ease-out'
            }; border-radius: 0.25rem; }`;
            document.head.append(style);
            untint = window.setTimeout(() => style?.remove(), TINT_MS);
            return true;
        };
        const cleanup = () => {
            window.clearTimeout(untint);
            style?.remove();
        };
        if (show()) return cleanup;

        const observer = new MutationObserver(() => {
            if (show()) stop();
        });
        const timeout = window.setTimeout(() => stop(), WAIT_MS);
        const stop = () => {
            observer.disconnect();
            window.clearTimeout(timeout);
        };
        observer.observe(document.body, { childList: true, subtree: true });
        return () => {
            stop();
            cleanup();
        };
    }, [hash]);
}
