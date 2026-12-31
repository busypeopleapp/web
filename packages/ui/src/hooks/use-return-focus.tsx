import { useLayoutEffect, useRef } from 'react';

/** The longest a closing panel's fade is waited for. */
const RETURN_WAIT_MS = 1000;

/**
 * Gives the focus back, when a panel or dialog closes, to where it was
 * when it opened: the message box after a `/` command, a header button…
 * Radix gives it back to its own trigger only; opened otherwise, the focus
 * would be lost on the page. Left alone when the user moved it elsewhere.
 *
 * @param open - Whether the panel is open.
 * @param instead - What gets the focus when where it was is gone from the
 *   page; asked once the panel is closed.
 */
export default function useReturnFocus(
    open: boolean,
    instead?: () => HTMLElement | null | undefined,
) {
    const before = useRef<Element | null>(null);
    const wasOpen = useRef(open);
    const other = useRef(instead);
    useLayoutEffect(() => {
        other.current = instead;
    });
    // Before the panel's own effects move the focus into it.
    useLayoutEffect(() => {
        const opened = open && !wasOpen.current;
        const closed = !open && wasOpen.current;
        wasOpen.current = open;
        if (opened) {
            before.current = document.activeElement;
            return;
        }
        if (!closed) return;
        const target = before.current;
        before.current = null;
        if (!(target instanceof HTMLElement)) return;
        // Once the panel let go of the focus and the page is shown again
        // to assistive technologies: a modal panel hides the rest of the
        // page (`aria-hidden`) until it has faded out, and focusing in
        // there is refused (a console warning). Not waited for long.
        const until = performance.now() + RETURN_WAIT_MS;
        let frame = 0;
        const give = () => {
            // It may go while the panel fades out.
            const to = target.isConnected ? target : other.current?.();
            const hidden = !!to?.closest('[aria-hidden="true"]');
            if (hidden && performance.now() < until) {
                frame = requestAnimationFrame(give);
                return;
            }
            const active = document.activeElement;
            const lost =
                !active ||
                active === document.body ||
                !!active.closest('[role="dialog"], [role="alertdialog"]');
            if (lost) to?.focus();
        };
        frame = requestAnimationFrame(give);
        return () => cancelAnimationFrame(frame);
    }, [open]);
}
