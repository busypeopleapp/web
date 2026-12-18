import * as React from 'react';

/** The narrowest a side panel can be made, in pixels. */
export const SHEET_MIN_WIDTH = 384;
/** What stays visible of the page beside it, to click and close it. */
const PAGE_MARGIN = 64;

/** The widest a side panel can be on this screen. */
export const sheetMaxWidth = () =>
    Math.max(SHEET_MIN_WIDTH, window.innerWidth - PAGE_MARGIN);

/** The width kept on this browser; one that no longer fits is forgotten. */
function loadWidth(key: string): null | number {
    try {
        const kept = localStorage.getItem(key);
        if (kept === null) return null;
        const width = Number(kept);
        if (width >= SHEET_MIN_WIDTH && width <= sheetMaxWidth()) return width;
        localStorage.removeItem(key);
    } catch {
        // No storage: the default.
    }
    return null;
}

function saveWidth(key: string, width: null | number) {
    try {
        if (width === null) localStorage.removeItem(key);
        else localStorage.setItem(key, String(width));
    } catch {
        // Kept for this page only.
    }
}

interface IUseSheetWidthOptions {
    /** Its width until resized, in pixels (3/4 of a small screen at most). */
    defaultWidth: number;
    /** The panel is open: the kept width is read again each time it opens. */
    open: boolean;
    /** Where the width is kept, in the browser (`localStorage`). */
    storageKey: string;
}

/**
 * The width of a side panel the user can resize with a `SheetResizer`, kept
 * on this browser. A kept width too large for the screen when the panel
 * opens is forgotten: the panel is back to its default.
 */
export default function useSheetWidth({
    defaultWidth,
    open,
    storageKey,
}: IUseSheetWidthOptions) {
    // Null: the default.
    const [width, setWidth] = React.useState<null | number>(null);
    // Before it is painted.
    React.useLayoutEffect(() => {
        if (open) setWidth(loadWidth(storageKey));
    }, [open, storageKey]);

    const resize = (next: number) => {
        const clamped = Math.round(
            Math.min(sheetMaxWidth(), Math.max(SHEET_MIN_WIDTH, next)),
        );
        setWidth(clamped);
        return clamped;
    };

    return {
        /** The width as CSS, within the window if it is made smaller. */
        cssWidth:
            width === null
                ? `min(75vw, ${defaultWidth}px)`
                : `min(${width}px, calc(100vw - ${PAGE_MARGIN}px))`,
        /** Back to the default, the kept width forgotten. */
        reset: () => {
            setWidth(null);
            saveWidth(storageKey, null);
        },
        /** Changes the width within its bounds, and returns it. */
        resize,
        /** Keeps a width returned by `resize`. */
        save: (next: number) => saveWidth(storageKey, next),
        /** In pixels. */
        width: width ?? defaultWidth,
    };
}

export type SheetWidth = ReturnType<typeof useSheetWidth>;
