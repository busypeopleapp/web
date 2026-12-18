/** The desktop sidebar's width at first, in pixels: icon rail and panel. */
export const SIDEBAR_DEFAULT_WIDTH = 350;
/** The narrowest and widest it can be made. */
export const SIDEBAR_MIN_WIDTH = 260;
export const SIDEBAR_MAX_WIDTH = 600;

const KEY = 'busypeople-sidebar-width';

/** A width kept within the bounds, in whole pixels. */
export function clampSidebarWidth(width: number): number {
    if (!Number.isFinite(width)) return SIDEBAR_DEFAULT_WIDTH;
    return Math.round(
        Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width)),
    );
}

/** The width kept on this browser, else the default. */
export function loadSidebarWidth(): number {
    try {
        const kept = localStorage.getItem(KEY);
        return kept === null
            ? SIDEBAR_DEFAULT_WIDTH
            : clampSidebarWidth(Number(kept));
    } catch {
        return SIDEBAR_DEFAULT_WIDTH;
    }
}

/** Keeps the width on this browser (the default: forgotten). */
export function saveSidebarWidth(width: number) {
    try {
        if (width === SIDEBAR_DEFAULT_WIDTH) {
            localStorage.removeItem(KEY);
        } else {
            localStorage.setItem(KEY, String(width));
        }
    } catch {
        // Kept for this page only.
    }
}
