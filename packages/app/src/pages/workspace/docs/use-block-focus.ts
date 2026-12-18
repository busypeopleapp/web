import { useEffect } from 'react';
import { useLocation } from 'react-router';

import { hashSelector } from '@busypeople/lib/documents/blocks';

/** How long the block may take to show up (the document loading). */
const WAIT_MS = 10_000;

/** How long the block stays tinted (the `block-focus` keyframes). */
const TINT_MS = 2_600;

/**
 * Shows the block the URL's hash leads to (`#block-<id>`, from a mention's
 * notification; `#todo-<task id>`, the to-do linked to a task): once the document shows it, scrolls it to the middle of
 * the screen and tints it a moment. A block no longer there is ignored:
 * the document stays at the top.
 *
 * The tint is a style rule naming the block, not an attribute on it: the
 * editor owns its DOM and drops what it didn't render.
 */
export function useBlockFocus() {
    const { hash } = useLocation();
    useEffect(() => {
        const selector = hashSelector(hash);
        if (!selector) return;
        let style: HTMLStyleElement | undefined;
        let untint: number | undefined;
        const show = (): boolean => {
            const element = document.querySelector<HTMLElement>(selector);
            if (!element) return false;
            const reduced = window.matchMedia(
                '(prefers-reduced-motion: reduce)',
            ).matches;
            element.scrollIntoView({
                behavior: reduced ? 'auto' : 'smooth',
                block: 'center',
            });
            style = document.createElement('style');
            style.textContent = `${selector} { animation: block-focus ${TINT_MS}ms ${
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
