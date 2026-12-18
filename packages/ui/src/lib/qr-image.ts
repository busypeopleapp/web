import jsQR from 'jsqr';

/** Larger images are scaled down to this, for a fast read. */
const MAX_SIDE = 1600;

/**
 * Reads the QR code in an image (a screenshot, a photo): what it holds,
 * or null when none is found.
 */
export async function readQrImage(file: Blob): Promise<null | string> {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const image = context.getImageData(0, 0, width, height);
    // Dark on light or the reverse (a dark theme's code).
    const found = jsQR(image.data, width, height, {
        inversionAttempts: 'attemptBoth',
    });
    return found?.data || null;
}

/**
 * A computer (a fine pointer that hovers): a camera there is rarely the
 * way to read a code, an image of it is.
 */
export function prefersQrImage(): boolean {
    return (
        typeof window !== 'undefined' &&
        !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
    );
}
