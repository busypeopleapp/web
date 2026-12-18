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
