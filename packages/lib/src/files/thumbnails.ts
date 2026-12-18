/**
 * Which thumbnail to ask for an image shown `wanted` pixels wide, from the
 * server's public settings: the smallest generated width that covers it,
 * else the largest. `undefined`: ask for the file itself, as no thumbnail
 * exists (thumbnails off, no widths, or an image no wider than the pick:
 * the server never scales up).
 *
 * @param wanted - How wide the image is shown, in pixels.
 * @param settings - `files.thumbnails_enabled` and `files.thumbnail_widths`
 * (comma-separated), as the public settings give them.
 * @param sourceWidth - The image's own width, when known.
 */
export function thumbnailWidth(
    wanted: number,
    settings: { enabled?: string; widths?: string },
    sourceWidth?: null | number,
): number | undefined {
    if (settings.enabled === 'false') return undefined;
    const widths = (settings.widths ?? '')
        .split(',')
        .map((w) => Number(w.trim()))
        .filter((w) => Number.isInteger(w) && w > 0)
        .sort((a, b) => a - b);
    if (!widths.length) return undefined;
    const pick = widths.find((w) => w >= wanted) ?? widths.at(-1)!;
    if (sourceWidth && sourceWidth <= pick) return undefined;
    return pick;
}
