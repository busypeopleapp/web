import {
    CallCompositor,
    type CompositorBackground,
    createSharedCanvas,
} from '@busypeople/ui/lib/call-compositor';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

/** The frame, and the mask (a quarter of it). */
const WIDTH = 320;
const HEIGHT = 180;
const MASK_WIDTH = 160;
const MASK_HEIGHT = 90;

/** The person, in the frame: off center, so a flip shows. */
const PERSON = { height: 80, width: 80, x: 40, y: 20 };
/** A patch the segmenter takes for a person, small and apart. */
const STRAY = { height: 8, width: 8, x: 280, y: 150 };

type Rect = typeof PERSON;

/** A frame: green (its top half) and blue, the person red. */
function frame(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#0f0';
    context.fillRect(0, 0, WIDTH, HEIGHT / 2);
    context.fillStyle = '#00f';
    context.fillRect(0, HEIGHT / 2, WIDTH, HEIGHT / 2);
    context.fillStyle = '#f00';
    context.fillRect(PERSON.x, PERSON.y, PERSON.width, PERSON.height);
    return canvas;
}

/** A background image: white on top, black below. */
async function image(): Promise<HTMLImageElement> {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, WIDTH, HEIGHT / 2);
    context.fillStyle = '#000';
    context.fillRect(0, HEIGHT / 2, WIDTH, HEIGHT / 2);
    const img = new Image();
    img.src = canvas.toDataURL();
    await img.decode();
    return img;
}

/** A mask as the segmenter gives it: 1 for the background, in floats. */
function mask(gl: WebGL2RenderingContext, people: Rect[]): WebGLTexture {
    const scale = WIDTH / MASK_WIDTH;
    const values = new Float32Array(MASK_WIDTH * MASK_HEIGHT).fill(1);
    for (const { height, width, x, y } of people) {
        for (let j = y / scale; j < (y + height) / scale; j++) {
            for (let i = x / scale; i < (x + width) / scale; i++) {
                values[j * MASK_WIDTH + i] = 0;
            }
        }
    }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.R32F,
        MASK_WIDTH,
        MASK_HEIGHT,
        0,
        gl.RED,
        gl.FLOAT,
        values,
    );
    gl.bindTexture(gl.TEXTURE_2D, null);
    return texture;
}

/** Composes frames; gives back the color at a point of the last one. */
async function compose(
    root: HTMLElement,
    background: CompositorBackground,
    people: Rect[],
    frames = 1,
) {
    const canvas = createSharedCanvas();
    const compositor = new CallCompositor(canvas);
    await expect(compositor.ready).toBe(false);
    const gl = canvas.getContext('webgl2')!;
    const source = frame();
    const texture = mask(gl, people);
    const shown = root.querySelector('canvas')!;
    const context = shown.getContext('2d')!;
    for (let i = 0; i < frames; i++) {
        compositor.findStray();
        compositor.update(texture, MASK_WIDTH, MASK_HEIGHT);
        compositor.draw(source, WIDTH, HEIGHT, background);
        context.drawImage(canvas, 0, 0);
        if (frames > 1) await new Promise((r) => setTimeout(r, 20));
    }
    await expect(compositor.ready).toBe(true);
    await expect(gl.getError()).toBe(gl.NO_ERROR);
    compositor.dispose();
    return (x: number, y: number) => [
        ...context.getImageData(x, y, 1, 1).data.slice(0, 3),
    ];
}

const meta: Meta = {
    render: () => <canvas height={HEIGHT} width={WIDTH} />,
    title: 'Lib/CallCompositor',
};

export default meta;
type Story = StoryObj;

/** The person where they were, the image the right way up behind them. */
export const OverAnImage: Story = {
    play: async ({ canvasElement }) => {
        const at = await compose(
            canvasElement,
            { image: await image(), kind: 'image' },
            [PERSON],
        );
        await expect(at(80, 60)).toEqual([255, 0, 0]);
        await expect(at(200, 20)).toEqual([255, 255, 255]);
        await expect(at(200, 160)).toEqual([0, 0, 0]);
    },
};

/** Blurred around the person, who stays sharp and doesn't bleed. */
export const OverABlur: Story = {
    play: async ({ canvasElement }) => {
        const at = await compose(canvasElement, { kind: 'blur', radius: 12 }, [
            PERSON,
        ]);
        await expect(at(80, 60)).toEqual([255, 0, 0]);
        // Far from the line between the two colors: as they were.
        await expect(at(250, 10)[1]).toBeGreaterThan(240);
        await expect(at(250, 170)[2]).toBeGreaterThan(240);
        // On it: both.
        const [, green, blue] = at(250, HEIGHT / 2);
        await expect(Math.abs(green - blue)).toBeLessThan(30);
        // Right beside the person: hardly any of their red.
        await expect(at(PERSON.x + PERSON.width + 6, 40)[0]).toBeLessThan(40);
    },
};

/** A small patch apart from the person goes, a moment later. */
export const DropsAStrayPatch: Story = {
    play: async ({ canvasElement }) => {
        const background = { image: await image(), kind: 'image' } as const;
        const people = [PERSON, STRAY];
        const first = await compose(canvasElement, background, people);
        await expect(first(284, 154)).toEqual([0, 0, 255]);
        const later = await compose(canvasElement, background, people, 30);
        await expect(later(284, 154)).toEqual([0, 0, 0]);
        await expect(later(80, 60)).toEqual([255, 0, 0]);
    },
};

/** The segmenter sets the shared canvas's size: ignored. */
export const KeepsItsSize: Story = {
    play: async () => {
        const canvas = createSharedCanvas();
        const { height, width } = canvas;
        canvas.width = 12;
        canvas.height = 34;
        await expect([canvas.width, canvas.height]).toEqual([width, height]);
    },
};

/** A mask as a platform gives it: bytes, 255 for the background. */
function byteMask(people: Rect[]): Uint8Array {
    const scale = WIDTH / MASK_WIDTH;
    const bytes = new Uint8Array(MASK_WIDTH * MASK_HEIGHT).fill(255);
    for (const { height, width, x, y } of people) {
        for (let j = y / scale; j < (y + height) / scale; j++) {
            for (let i = x / scale; i < (x + width) / scale; i++) {
                bytes[j * MASK_WIDTH + i] = 0;
            }
        }
    }
    return bytes;
}

/**
 * A mask as bytes (rows from the top, any width): the person where they
 * were, the image the right way up behind them, as with a texture.
 */
export const TakesAMaskAsBytes: Story = {
    play: async ({ canvasElement }) => {
        const canvas = document.createElement('canvas');
        const compositor = new CallCompositor(canvas);
        const gl = canvas.getContext('webgl2')!;
        const context = canvasElement
            .querySelector('canvas')!
            .getContext('2d')!;
        compositor.updateBytes(byteMask([PERSON]), MASK_WIDTH, MASK_HEIGHT);
        await expect(compositor.ready).toBe(true);
        compositor.draw(frame(), WIDTH, HEIGHT, {
            image: await image(),
            kind: 'image',
        });
        context.drawImage(canvas, 0, 0);
        const at = (x: number, y: number) => [
            ...context.getImageData(x, y, 1, 1).data.slice(0, 3),
        ];
        await expect(at(80, 60)).toEqual([255, 0, 0]);
        await expect(at(200, 20)).toEqual([255, 255, 255]);
        await expect(at(200, 160)).toEqual([0, 0, 0]);
        // A width that isn't a multiple of 4.
        const odd = new Uint8Array(7 * 5).fill(255);
        compositor.updateBytes(odd, 7, 5);
        await expect(gl.getError()).toBe(gl.NO_ERROR);
        compositor.dispose();
    },
};

/** The next animation frame. */
const nextFrame = () => new Promise((r) => requestAnimationFrame(r));

/**
 * The frame read back small, on a later frame, without waiting for the
 * GPU: RGBA, rows from the top; one copy at a time.
 */
export const ReadsTheFrameBackSmall: Story = {
    play: async () => {
        const canvas = document.createElement('canvas');
        const compositor = new CallCompositor(canvas);
        const gl = canvas.getContext('webgl2')!;
        const width = WIDTH / 4;
        const height = HEIGHT / 4;
        await expect(compositor.takeSample()).toBeNull();
        await expect(compositor.sample(frame(), width, height)).toBe(true);
        // On its way: not asked again.
        await expect(compositor.sample(frame(), width, height)).toBe(false);
        let sample = compositor.takeSample();
        for (let i = 0; !sample && i < 60; i++) {
            await nextFrame();
            sample = compositor.takeSample();
        }
        await expect(sample).not.toBeNull();
        const { data } = sample!;
        await expect([sample!.width, sample!.height]).toEqual([width, height]);
        const at = (x: number, y: number) => [
            ...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4),
        ];
        // Green on top, blue below, the person red near the top left.
        await expect(at(70, 2)).toEqual([0, 255, 0, 255]);
        await expect(at(70, height - 3)).toEqual([0, 0, 255, 255]);
        await expect(at(20, 15)).toEqual([255, 0, 0, 255]);
        // Taken: another may be asked for.
        await expect(compositor.takeSample()).toBeNull();
        await expect(compositor.sample(frame(), width, height)).toBe(true);
        await expect(gl.getError()).toBe(gl.NO_ERROR);
        compositor.dispose();
    },
};

/**
 * The person (all green here) over black after 100 ms of masks at
 * `perSecond`: from all person to mostly background (byte 221). Returns
 * how much of them shows, 0 to 255.
 */
async function smoothedOver100ms(perSecond: number): Promise<number> {
    const canvas = document.createElement('canvas');
    const compositor = new CallCompositor(canvas);
    const size = MASK_WIDTH * MASK_HEIGHT;
    compositor.updateBytes(new Uint8Array(size), MASK_WIDTH, MASK_HEIGHT, {
        at: 0,
    });
    const every = 1000 / perSecond;
    for (let at = every; at <= 100 + 1e-6; at += every) {
        compositor.updateBytes(
            new Uint8Array(size).fill(221),
            MASK_WIDTH,
            MASK_HEIGHT,
            { at },
        );
    }
    const source = document.createElement('canvas');
    source.width = WIDTH;
    source.height = HEIGHT;
    const sourceContext = source.getContext('2d')!;
    sourceContext.fillStyle = '#0f0';
    sourceContext.fillRect(0, 0, WIDTH, HEIGHT);
    const black = new Image();
    black.src = (() => {
        const c = document.createElement('canvas');
        c.width = WIDTH;
        c.height = HEIGHT;
        c.getContext('2d')!.fillRect(0, 0, WIDTH, HEIGHT);
        return c.toDataURL();
    })();
    await black.decode();
    compositor.draw(source, WIDTH, HEIGHT, { image: black, kind: 'image' });
    const shown = document.createElement('canvas');
    shown.width = WIDTH;
    shown.height = HEIGHT;
    const context = shown.getContext('2d')!;
    context.drawImage(canvas, 0, 0);
    compositor.dispose();
    return context.getImageData(WIDTH / 2, HEIGHT / 2, 1, 1).data[1];
}

/**
 * Smoothing goes by time, not by mask: 20 masks a second blend as much as
 * 30 over the same 100 ms (per mask, 20 a second would keep more of the
 * person).
 */
export const SmoothsByTime: Story = {
    play: async () => {
        const at20 = await smoothedOver100ms(20);
        const at30 = await smoothedOver100ms(30);
        await expect(Math.abs(at20 - at30)).toBeLessThanOrEqual(4);
        // Partway: neither the person whole nor gone.
        await expect(at30).toBeGreaterThan(100);
        await expect(at30).toBeLessThan(240);
    },
};

/** A patch beside the person, apart from them, and a bridge joining them. */
const PATCH = { height: 8, width: 8, x: 140, y: 40 };
const BRIDGE = { height: 4, width: 20, x: 120, y: 42 };

/**
 * Composes masks over time, a frame every 20 ms, over the white and black
 * image; `people(t)` says who is there at `t` ms. Gives back the color at
 * `point` for each frame, and when the first one `until` matched (-1 for
 * none): its frames are given from then on, `people` getting the time
 * since. Without `until`, from the start.
 */
async function overTime(
    people: (t: number) => Rect[],
    durationMs: number,
    point: [number, number],
    until?: (color: number[]) => boolean,
): Promise<number[][]> {
    const canvas = createSharedCanvas();
    const compositor = new CallCompositor(canvas);
    const source = frame();
    const background = { image: await image(), kind: 'image' } as const;
    const shown = document.createElement('canvas');
    shown.width = WIDTH;
    shown.height = HEIGHT;
    const context = shown.getContext('2d', { willReadFrequently: true })!;
    const colors: number[][] = [];
    // Before `until` matched: the time at -1, as `people` sees it.
    let since = until ? -1 : performance.now();
    const deadline = performance.now() + 3000 + durationMs;
    while (performance.now() < deadline) {
        const t = since < 0 ? -1 : performance.now() - since;
        if (t >= durationMs) break;
        compositor.findStray();
        compositor.updateBytes(byteMask(people(t)), MASK_WIDTH, MASK_HEIGHT);
        compositor.draw(source, WIDTH, HEIGHT, background);
        context.drawImage(canvas, 0, 0);
        const color = [
            ...context.getImageData(...point, 1, 1).data.slice(0, 3),
        ];
        if (since < 0 && until?.(color)) since = performance.now();
        else if (since >= 0) colors.push(color);
        await new Promise((r) => setTimeout(r, 20));
    }
    compositor.dispose();
    return colors;
}

const isWhite = (c: number[]) => c.every((v) => v > 230);
const isGreen = (c: number[]) => c[1] > 230 && c[0] < 30 && c[2] < 30;
const PATCH_CENTER: [number, number] = [PATCH.x + 4, PATCH.y + 4];

/**
 * A patch beside the person (a table's corner), apart at first, then
 * joined to them and apart again every 150 ms (as the checks see it): it
 * stays removed, the image behind, instead of switching on and off.
 */
export const KeepsAFlickeringPatchRemoved: Story = {
    play: async () => {
        // Apart until removed, then joined and apart in turns.
        const colors = await overTime(
            (t) =>
                t < 0 || Math.floor(t / 150) % 2
                    ? [PERSON, PATCH]
                    : [PERSON, PATCH, BRIDGE],
            1200,
            PATCH_CENTER,
            (color) => isWhite(color),
        );
        await expect(colors.length).toBeGreaterThan(20);
        await expect(colors.filter((c) => !isWhite(c))).toEqual([]);
    },
};

/** Joined to the person all along: kept all along. */
export const KeepsAJoinedRegion: Story = {
    play: async () => {
        const colors = await overTime(
            () => [PERSON, PATCH, BRIDGE],
            1000,
            PATCH_CENTER,
        );
        await expect(colors.filter((c) => !isGreen(c))).toEqual([]);
    },
};

/**
 * An arm apart from the body by a thin gap (3 pixels of the mask): one
 * person still, kept, though far smaller than the body.
 */
export const KeepsAnArmAcrossAGap: Story = {
    play: async () => {
        const arm = { height: 60, width: 14, x: 126, y: 30 };
        const colors = await overTime(() => [PERSON, arm], 1000, [133, 60]);
        await expect(colors.filter((c) => !isGreen(c))).toEqual([]);
    },
};

/** A frame all green, its person a red square at `x`. */
function squareAt(x: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#0f0';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = '#f00';
    context.fillRect(x, 50, 60, 80);
    return canvas;
}

/** An image all black. */
async function blackImage(): Promise<HTMLImageElement> {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    canvas.getContext('2d')!.fillRect(0, 0, WIDTH, HEIGHT);
    const img = new Image();
    img.src = canvas.toDataURL();
    await img.decode();
    return img;
}

/** Holds `source` for its mask: asks for its copy, and waits it out. */
async function hold(compositor: CallCompositor, source: HTMLCanvasElement) {
    await expect(
        compositor.sample(source, WIDTH / 4, HEIGHT / 4, {
            height: HEIGHT,
            width: WIDTH,
        }),
    ).toBe(true);
    for (let i = 0; i < 60 && !compositor.takeSample(); i++) {
        await new Promise((r) => requestAnimationFrame(r));
    }
}

/**
 * The person's green (0 to 255) at the middle of a still frame, over masks
 * that switch between sure and unsure (an accessory's edge), 33 ms apart.
 */
async function stillOverSwitchingMasks(
    memory: number | { moving: number; still: number },
): Promise<number[]> {
    const canvas = document.createElement('canvas');
    const compositor = new CallCompositor(canvas);
    const black = await blackImage();
    const green = squareAt(-100);
    const shown = document.createElement('canvas');
    shown.width = WIDTH;
    shown.height = HEIGHT;
    const context = shown.getContext('2d', { willReadFrequently: true })!;
    const size = MASK_WIDTH * MASK_HEIGHT;
    await hold(compositor, green);
    const values: number[] = [];
    for (let i = 0; i < 20; i++) {
        const mask = new Uint8Array(size).fill(i % 2 ? 230 : 0);
        compositor.updateBytes(mask, MASK_WIDTH, MASK_HEIGHT, {
            at: i * 33,
            memory,
        });
        compositor.drawHeld({ image: black, kind: 'image' });
        context.drawImage(canvas, 0, 0);
        if (i >= 4) {
            values.push(
                context.getImageData(WIDTH / 2, HEIGHT / 2, 1, 1).data[1],
            );
        }
    }
    compositor.dispose();
    return values;
}

const MOTION = { moving: 0.2, still: 0.8 };

/**
 * Smoothing by motion: where the picture is still, a mask that switches
 * between two values stays steady (light smoothing alone flickers).
 */
export const KeepsAStillRegionSteady: Story = {
    play: async () => {
        const range = (values: number[]) =>
            Math.max(...values) - Math.min(...values);
        const byMotion = await stillOverSwitchingMasks(MOTION);
        await expect(range(byMotion)).toBeLessThanOrEqual(10);
        await expect(Math.min(...byMotion)).toBeGreaterThan(200);
        const light = await stillOverSwitchingMasks(0.2);
        await expect(range(light)).toBeGreaterThan(60);
    },
};

/**
 * The person's color at their old place and at their new one, two masks
 * after they moved 100 pixels, each frame held with its own mask.
 */
async function afterAMove(
    memory: number | { moving: number; still: number },
): Promise<{ left: number[]; reached: number[] }> {
    const canvas = document.createElement('canvas');
    const compositor = new CallCompositor(canvas);
    const black = await blackImage();
    const shown = document.createElement('canvas');
    shown.width = WIDTH;
    shown.height = HEIGHT;
    const context = shown.getContext('2d', { willReadFrequently: true })!;
    const square = (x: number) => [{ height: 80, width: 60, x, y: 50 }];
    for (const [i, x] of [20, 20, 20, 120, 120].entries()) {
        await hold(compositor, squareAt(x));
        compositor.updateBytes(byteMask(square(x)), MASK_WIDTH, MASK_HEIGHT, {
            at: i * 50,
            memory,
        });
        compositor.drawHeld({ image: black, kind: 'image' });
    }
    context.drawImage(canvas, 0, 0);
    const at = (x: number, y: number) => [
        ...context.getImageData(x, y, 1, 1).data.slice(0, 3),
    ];
    compositor.dispose();
    return { left: at(50, 90), reached: at(150, 90) };
}

/**
 * Smoothing by motion: a moving person's edges follow them within a
 * couple of frames (strong smoothing alone would trail behind).
 */
export const FollowsAMovingEdge: Story = {
    play: async () => {
        const { left, reached } = await afterAMove(MOTION);
        // Their old place: the image; their new one: them.
        await expect(left).toEqual([0, 0, 0]);
        await expect(reached).toEqual([255, 0, 0]);
        // Strong smoothing everywhere: the old place still shows the frame.
        const strong = await afterAMove(0.8);
        await expect(strong.left).not.toEqual([0, 0, 0]);
    },
};
