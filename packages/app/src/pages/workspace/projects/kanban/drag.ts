import { createContext, useContext, useEffect, useState } from 'react';

/** Media query of a touch screen as the main pointer (phones, tablets). */
const COARSE_POINTER = '(pointer: coarse)';

/**
 * Whether cards can be dragged on this device. Off on touch screens: there,
 * a swipe on a card must scroll the board, and doing both is hard to use.
 * A tap still opens the task panel.
 */
export function useCardDragSupported(): boolean {
    const [coarse, setCoarse] = useState(
        () =>
            typeof window !== 'undefined' &&
            window.matchMedia(COARSE_POINTER).matches,
    );

    useEffect(() => {
        const mql = window.matchMedia(COARSE_POINTER);
        const onChange = () => setCoarse(mql.matches);
        mql.addEventListener('change', onChange);
        onChange();
        return () => mql.removeEventListener('change', onChange);
    }, []);

    return !coarse;
}

/** Whether the board's cards can be dragged (see `useCardDragSupported`). */
export const CardDragContext = createContext(true);

/** Whether the board's cards can be dragged. */
export const useCardDrag = () => useContext(CardDragContext);

/** Where the dismissal of the touch screen notice is kept, on this browser. */
const TOUCH_NOTICE_KEY = 'busypeople-kanban-touch-notice-dismissed';

/**
 * Whether the notice that cards can't be dragged on a touch screen was
 * dismissed on this browser, and how to dismiss it.
 */
export function useTouchNoticeDismissed(): [boolean, () => void] {
    const [dismissed, setDismissed] = useState(() => {
        try {
            return localStorage.getItem(TOUCH_NOTICE_KEY) === '1';
        } catch {
            return false;
        }
    });
    const dismiss = () => {
        setDismissed(true);
        try {
            localStorage.setItem(TOUCH_NOTICE_KEY, '1');
        } catch {
            // Dismissed for this page only.
        }
    };
    return [dismissed, dismiss];
}
