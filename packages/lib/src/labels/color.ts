/** A category's or value's color when none is set. */
const LABEL_DEFAULT_COLOR = '#6b7280';
/** Dark text, on light chips. */
export const LABEL_DARK_TEXT = '#111827';
/** Light text, on the others. */
export const LABEL_LIGHT_TEXT = '#ffffff';

/** A `#rgb` or `#rrggbb` color's channels (0–255), or null. */
function channels(color: string): [number, number, number] | null {
    const hex = color.trim().replace(/^#/, '');
    const full =
        hex.length === 3
            ? [...hex].map((c) => c + c).join('')
            : hex.length === 6
              ? hex
              : null;
    if (!full || !/^[\da-f]{6}$/i.test(full)) return null;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [
        number,
        number,
        number,
    ];
}

/** A color's relative luminance (WCAG), or null when it can't be read. */
export function luminance(color: string): number | null {
    const rgb = channels(color);
    if (!rgb) return null;
    const [r, g, b] = rgb.map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast ratio of two luminances (WCAG): 1 to 21. */
function contrast(a: number, b: number): number {
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * The text color of a chip whose background goes from one color to the
 * other: white, or dark when it reads better on the lighter end (both ends
 * light). Colors that can't be read count as the default grey.
 */
export function labelTextColor(from: string, to: string): string {
    const fallback = luminance(LABEL_DEFAULT_COLOR)!;
    const lighter = Math.max(
        luminance(from) ?? fallback,
        luminance(to) ?? fallback,
    );
    const light = contrast(lighter, luminance(LABEL_LIGHT_TEXT)!);
    const dark = contrast(lighter, luminance(LABEL_DARK_TEXT)!);
    return light >= dark ? LABEL_LIGHT_TEXT : LABEL_DARK_TEXT;
}
