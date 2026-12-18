import { type RefObject, useLayoutEffect, useState } from 'react';

/** Smallest height given to the element, on short screens. */
const MIN_HEIGHT = 320;

/**
 * Height that makes an element end at the bottom of the page's scroll area
 * (the dashboard's `<main>`), minus that area's bottom padding and the page
 * padding. Updated when the window or the content above it changes size.
 *
 * Used by the board, so its columns scroll their own cards and its
 * horizontal scrollbar stays on screen instead of under a tall board.
 */
export function useFillHeight(
    ref: RefObject<HTMLElement | null>,
    bottomGap = 16,
): number | undefined {
    const [height, setHeight] = useState<number | undefined>(undefined);

    useLayoutEffect(() => {
        const el = ref.current;
        const main = el?.closest('main');
        if (!el || !main) return;

        const measure = () => {
            // Position inside the scroll area, whatever it is scrolled to.
            const top =
                el.getBoundingClientRect().top -
                main.getBoundingClientRect().top +
                main.scrollTop;
            const padding = parseFloat(getComputedStyle(main).paddingBottom);
            setHeight(
                Math.max(
                    MIN_HEIGHT,
                    Math.floor(main.clientHeight - top - padding - bottomGap),
                ),
            );
        };

        measure();
        // The window, and content above the element (alerts, toolbars,
        // tabs wrapping), change where it starts.
        const observer = new ResizeObserver(measure);
        observer.observe(main);
        if (el.parentElement) observer.observe(el.parentElement);
        window.addEventListener('resize', measure);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [ref, bottomGap]);

    return height;
}
