/**
 * The zoom levels of the day and week views: one hour's height, in pixels.
 * The smallest shows a whole day, the largest a quarter of an hour 40
 * pixels high.
 */
export const ZOOM_LEVELS = [16, 24, 32, 40, 48, 64, 80, 96, 128, 160];

/**
 * The largest zoom showing so many hours whole in so much room (the
 * smallest when none does).
 *
 * @param hours - The hours to show.
 * @param room - The height they have, in pixels.
 */
export function fitZoom(hours: number, room: number): number {
    return (
        [...ZOOM_LEVELS].reverse().find((h) => h * hours <= room) ??
        ZOOM_LEVELS[0]!
    );
}

/**
 * The next zoom level in or out from one (which may be between levels),
 * or null at the end.
 */
export function stepZoom(from: number, step: 'in' | 'out'): null | number {
    return step === 'in'
        ? (ZOOM_LEVELS.find((h) => h > from) ?? null)
        : ([...ZOOM_LEVELS].reverse().find((h) => h < from) ?? null);
}
