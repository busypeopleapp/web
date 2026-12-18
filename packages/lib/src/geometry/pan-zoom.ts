/** What's shown of a drawing: its scale, and where its corner is. */
export interface IPanZoom {
    scale: number;
    x: number;
    y: number;
}

/** As drawn, fitted to its box. */
export const PAN_ZOOM_FIT: IPanZoom = { scale: 1, x: 0, y: 0 };

/** The scales allowed: a quarter to eight times. */
const MIN_SCALE = 0.25;
const MAX_SCALE = 8;

/** One step of the buttons and keys. */
export const ZOOM_STEP = 1.25;

/**
 * Zoomed by a factor around a point of the box (the pointer, its
 * centre): that point stays where it is. The scale stays within bounds.
 */
export function zoomAt(
    view: IPanZoom,
    factor: number,
    point: { x: number; y: number },
): IPanZoom {
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor));
    const k = scale / view.scale;
    return {
        scale,
        x: point.x - (point.x - view.x) * k,
        y: point.y - (point.y - view.y) * k,
    };
}

/** Moved by so many pixels of the box. */
export function panBy(view: IPanZoom, dx: number, dy: number): IPanZoom {
    return { ...view, x: view.x + dx, y: view.y + dy };
}

/** A wheel's turn as a zoom factor: up zooms in. */
export function wheelFactor(deltaY: number): number {
    return Math.exp(-deltaY * 0.002);
}
