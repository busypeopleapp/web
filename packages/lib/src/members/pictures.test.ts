import {
    centerCrop,
    clampCrop,
    cropArea,
    isAnimatedGif,
    parseMemberPictures,
    pictureFileProblem,
    pictureImageProblem,
    pictureRendition,
} from '@busypeople/lib/members/pictures';

import { describe, expect, it } from 'vitest';

/** A GIF with `frames` image descriptors (1×1, no color tables). */
function gif(frames: number): Uint8Array {
    const head = [...'GIF89a'].map((c) => c.charCodeAt(0));
    const screen = [1, 0, 1, 0, 0, 0, 0];
    const frame = [
        // Graphic control extension.
        0x21, 0xf9, 0x04, 0, 0, 0, 0, 0,
        // Image descriptor, no local table.
        0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0,
        // LZW size, one data block, terminator.
        0x02, 0x02, 0x44, 0x01, 0,
    ];
    return new Uint8Array([
        ...head,
        ...screen,
        ...Array.from({ length: frames }, () => frame).flat(),
        0x3b,
    ]);
}

describe('member pictures', () => {
    it('picks the smallest sharp rendition', () => {
        expect(pictureRendition(24, 2)).toBe(64);
        expect(pictureRendition(40, 2)).toBe(128);
        expect(pictureRendition(96, 2)).toBe(256);
        expect(pictureRendition(200, 3)).toBe(256);
    });

    it('checks a file’s type and weight', () => {
        expect(
            pictureFileProblem({ size: 1000, type: 'image/png' }),
        ).toBeNull();
        expect(pictureFileProblem({ size: 1000, type: 'image/svg+xml' })).toBe(
            'format',
        );
        expect(
            pictureFileProblem({ size: 6 * 1024 * 1024, type: 'image/jpeg' }),
        ).toBe('size');
    });

    it('tells an animated GIF from a still one', () => {
        expect(isAnimatedGif(gif(1))).toBe(false);
        expect(isAnimatedGif(gif(3))).toBe(true);
        expect(isAnimatedGif(new Uint8Array([0xff, 0xd8, 0xff]))).toBe(false);
    });

    it('needs an image of 128px or more on its short side', () => {
        expect(pictureImageProblem({ height: 127, width: 900 })).toBe('small');
        expect(pictureImageProblem({ height: 128, width: 128 })).toBeNull();
        expect(
            pictureImageProblem({ animated: true, height: 500, width: 500 }),
        ).toBe('animated');
    });

    it('keeps the image covering the cropper', () => {
        const c = clampCrop({
            height: 1000,
            view: 200,
            width: 2000,
            x: 50,
            y: -500,
            zoom: 1,
        });
        // Scale 0.2: the image is 400×200 in a 200px view.
        expect(c).toMatchObject({ x: 0, y: 0 });
        expect(clampCrop({ ...c, x: -999 }).x).toBe(-200);
    });

    it('crops the centered square, exported at 512px at most', () => {
        const c = centerCrop({ height: 1000, view: 200, width: 2000, zoom: 1 });
        expect(cropArea(c)).toEqual({
            exportSide: 512,
            side: 1000,
            x: 500,
            y: 0,
        });
        // Zoomed in on a small image: never exported under 128px.
        const small = centerCrop({
            height: 200,
            view: 200,
            width: 200,
            zoom: 2,
        });
        expect(cropArea(small)).toMatchObject({ exportSide: 128, side: 100 });
    });

    it('reads the workspace setting, on by default', () => {
        expect(parseMemberPictures([])).toBe(true);
        expect(
            parseMemberPictures([
                {
                    key: 'workspace.member_pictures',
                    kind: 'bool',
                    value: 'false',
                },
            ]),
        ).toBe(false);
    });
});
