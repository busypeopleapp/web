/** A face, in shares (0 to 1) of the frame's width and height. */
export interface IFaceBox {
    height: number;
    width: number;
    x: number;
    y: number;
}

/**
 * The part of the frame shown: its center, in shares of the frame, and
 * how much it is zoomed (1: the whole frame).
 */
export interface IFraming {
    x: number;
    y: number;
    zoom: number;
}

/** The whole frame. */
export const FULL_FRAME: IFraming = { x: 0.5, y: 0.5, zoom: 1 };

/** The most the framing zooms in. */
export const MAX_ZOOM = 1.8;
/** How much of the shown height the face takes. */
const FACE_SHARE = 0.3;
/** Where the face's center sits, from the top of what is shown. */
const FACE_FROM_TOP = 0.4;
/** Each frame moves this share of the way to where it should be. */
const EASE = 0.08;
/** Changes smaller than this (in shares) are left alone: no wobble. */
const DEAD_ZONE = 0.02;

const clamp = (v: number, min: number, max: number) =>
    Math.min(max, Math.max(min, v));

/** Keeps a framing within the frame: what is shown never goes past it. */
function inside(f: IFraming): IFraming {
    const zoom = clamp(f.zoom, 1, MAX_ZOOM);
    const half = 0.5 / zoom;
    return {
        x: clamp(f.x, half, 1 - half),
        y: clamp(f.y, half, 1 - half),
        zoom,
    };
}

/**
 * Where to frame a face, the way video calls do: head and neck, the face a
 * little above the middle, at a steady size (zoomed between 1 and
 * {@link MAX_ZOOM}), never past the frame's edges.
 */
export function frameFace(face: IFaceBox): IFraming {
    const zoom = clamp(FACE_SHARE / Math.max(face.height, 0.01), 1, MAX_ZOOM);
    const shown = 1 / zoom;
    return inside({
        x: face.x + face.width / 2,
        // The face's center at FACE_FROM_TOP of what is shown.
        y: face.y + face.height / 2 + (0.5 - FACE_FROM_TOP) * shown,
        zoom,
    });
}

/**
 * The next framing, moving smoothly from `current` toward `target`: a bit
 * of the way each frame, nothing for small changes (so a still face stays
 * still).
 */
export function easeFraming(current: IFraming, target: IFraming): IFraming {
    const far =
        Math.abs(target.x - current.x) > DEAD_ZONE ||
        Math.abs(target.y - current.y) > DEAD_ZONE ||
        Math.abs(target.zoom - current.zoom) > DEAD_ZONE * 2;
    if (!far) return current;
    return inside({
        x: current.x + (target.x - current.x) * EASE,
        y: current.y + (target.y - current.y) * EASE,
        zoom: current.zoom + (target.zoom - current.zoom) * EASE,
    });
}

/**
 * The part of a `width` × `height` frame a framing shows, in pixels: the
 * source rectangle to draw.
 */
export function framingRect(
    f: IFraming,
    width: number,
    height: number,
): { height: number; width: number; x: number; y: number } {
    const w = width / f.zoom;
    const h = height / f.zoom;
    return {
        height: h,
        width: w,
        x: f.x * width - w / 2,
        y: f.y * height - h / 2,
    };
}
