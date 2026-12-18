import type { IWorkspaceSetting } from '@busypeople/lib/chats/settings';

/** The renditions the server makes of a picture, in px. */
export const PICTURE_RENDITIONS = [64, 128, 256] as const;
export type PictureRendition = (typeof PICTURE_RENDITIONS)[number];

/** What the server takes (it checks again, 422 on `picture`). */
const PICTURE_RULES = {
    /** Exported from the cropper this wide, when the source allows. */
    exportSide: 512,
    maxBytes: 5 * 1024 * 1024,
    maxSide: 2048,
    minSide: 128,
    types: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
} as const;

/**
 * The rendition to download for an avatar shown `size` CSS px wide on a
 * screen of `ratio` device pixels per px: the smallest that's sharp, the
 * largest when none is.
 */
export function pictureRendition(size: number, ratio = 1): PictureRendition {
    const needed = size * Math.max(1, ratio);
    return (
        PICTURE_RENDITIONS.find((r) => r >= needed) ??
        PICTURE_RENDITIONS[PICTURE_RENDITIONS.length - 1]
    );
}

/** Why a file can't be a picture, before reading it. */
export type PictureFileProblem = 'format' | 'size';

/** Checks a picked file: its type and its weight. */
export function pictureFileProblem(file: {
    size: number;
    type: string;
}): null | PictureFileProblem {
    if (!(PICTURE_RULES.types as readonly string[]).includes(file.type)) {
        return 'format';
    }
    if (file.size > PICTURE_RULES.maxBytes) return 'size';
    return null;
}

/**
 * Whether a GIF has more than one frame (animated pictures aren't taken):
 * its image descriptors counted, its extensions and data skipped.
 */
export function isAnimatedGif(bytes: Uint8Array): boolean {
    const header = String.fromCharCode(...bytes.subarray(0, 6));
    if (header !== 'GIF87a' && header !== 'GIF89a') return false;
    let at = 13;
    // The global color table, when there is one.
    const flags = bytes[10] ?? 0;
    if (flags & 0x80) at += 3 * 2 ** ((flags & 0x07) + 1);
    /** Skips data sub-blocks: from a size byte, to after the terminator. */
    const skipBlocks = (from: number) => {
        let i = from;
        while (i < bytes.length && bytes[i] !== 0) i += bytes[i] + 1;
        return i + 1;
    };
    let frames = 0;
    while (at < bytes.length) {
        const block = bytes[at];
        if (block === 0x2c) {
            frames += 1;
            if (frames > 1) return true;
            const local = bytes[at + 9] ?? 0;
            at += 10;
            if (local & 0x80) at += 3 * 2 ** ((local & 0x07) + 1);
            // The LZW minimum code size, then the image data.
            at = skipBlocks(at + 1);
        } else if (block === 0x21) {
            // An extension: its label, then its sub-blocks.
            at = skipBlocks(at + 2);
        } else {
            // The trailer (0x3b), or something unexpected: the end.
            break;
        }
    }
    return false;
}

/** Why an image, once read, can't be a picture. */
export type PictureImageProblem = 'small' | 'animated';

/** Checks an image read: big enough to crop a picture from. */
export function pictureImageProblem(image: {
    animated?: boolean;
    height: number;
    width: number;
}): null | PictureImageProblem {
    if (image.animated) return 'animated';
    if (Math.min(image.width, image.height) < PICTURE_RULES.minSide) {
        return 'small';
    }
    return null;
}

/** Where the image is in the cropper: its zoom, and its offset in px. */
export interface ICropView {
    /** The image's natural size. */
    height: number;
    /** The cropper's side, in px. */
    view: number;
    width: number;
    /** Translation of the image's top left corner in the view. */
    x: number;
    y: number;
    /** 1: the image's short side fills the view. */
    zoom: number;
}

/** The scale from the image's px to the view's. */
function scaleOf(c: ICropView): number {
    return (c.view / Math.min(c.width, c.height)) * c.zoom;
}

/** The view with its offset kept so the image always covers it. */
export function clampCrop(c: ICropView): ICropView {
    const zoom = Math.min(Math.max(c.zoom, 1), 8);
    const scale = scaleOf({ ...c, zoom });
    const clamp = (v: number, size: number) =>
        Math.min(0, Math.max(c.view - size * scale, v));
    return {
        ...c,
        x: clamp(c.x, c.width),
        y: clamp(c.y, c.height),
        zoom,
    };
}

/** The view centered on the image, at a zoom. */
export function centerCrop(
    c: Omit<ICropView, 'x' | 'y'> & { zoom: number },
): ICropView {
    const scale = scaleOf({ ...c, x: 0, y: 0 });
    return clampCrop({
        ...c,
        x: (c.view - c.width * scale) / 2,
        y: (c.view - c.height * scale) / 2,
    });
}

/**
 * The square of the image the view shows, in the image's px, and the side
 * to export it at: 512 when the source allows, never under 128.
 */
export function cropArea(c: ICropView): {
    exportSide: number;
    side: number;
    x: number;
    y: number;
} {
    const clamped = clampCrop(c);
    const scale = scaleOf(clamped);
    const side = clamped.view / scale;
    return {
        exportSide: Math.max(
            PICTURE_RULES.minSide,
            Math.min(PICTURE_RULES.exportSide, Math.floor(side)),
        ),
        side,
        // Never negative: `|| 0` turns -0 into 0.
        x: -clamped.x / scale || 0,
        y: -clamped.y / scale || 0,
    };
}

/** Whether members have pictures (`workspace.member_pictures`), on until read. */
export function parseMemberPictures(list: IWorkspaceSetting[]): boolean {
    const v = list.find((s) => s.key === 'workspace.member_pictures')?.value;
    return v === undefined ? true : v.trim() === 'true';
}
