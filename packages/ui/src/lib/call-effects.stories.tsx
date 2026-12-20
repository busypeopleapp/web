import type { IFaceBox } from '@busypeople/lib/media/framing';
import {
    type IVideoProcessing,
    VideoEffectsProcessor,
} from '@busypeople/ui/lib/call-effects';
import {
    ANSWER_TIMEOUT_MS,
    type ICallFinder,
    type ICallVision,
    type ICallVisionFrame,
    type ICallVisionMask,
    SAMPLE_WIDTH,
} from '@busypeople/ui/lib/call-vision';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';

/** The camera's frame: green (its top half) and blue, the person red. */
const WIDTH = 320;
const HEIGHT = 180;
const PERSON = { height: 80, width: 80, x: 40, y: 20 };
/** The frame given to the platform, and its masks. */
const SAMPLE_HEIGHT = (SAMPLE_WIDTH * HEIGHT) / WIDTH;
const MASK_WIDTH = 256;
const MASK_HEIGHT = (MASK_WIDTH * HEIGHT) / WIDTH;

type Color = [number, number, number];
const GREEN: Color = [0, 255, 0];
const RED: Color = [255, 0, 0];
const WHITE: Color = [255, 255, 255];

/** A camera: a canvas drawn on every animation frame, streamed. */
function camera(): { stop: () => void; track: MediaStreamTrack } {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d')!;
    let running = true;
    const paint = () => {
        if (!running) return;
        context.fillStyle = '#0f0';
        context.fillRect(0, 0, WIDTH, HEIGHT / 2);
        context.fillStyle = '#00f';
        context.fillRect(0, HEIGHT / 2, WIDTH, HEIGHT / 2);
        context.fillStyle = '#f00';
        context.fillRect(PERSON.x, PERSON.y, PERSON.width, PERSON.height);
        requestAnimationFrame(paint);
    };
    paint();
    const track = canvas.captureStream(30).getVideoTracks()[0];
    return {
        stop: () => {
            running = false;
            track.stop();
        },
        track,
    };
}

/** A background image: white on top, black below. */
function imageURL(): string {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, WIDTH, HEIGHT / 2);
    context.fillStyle = '#000';
    context.fillRect(0, HEIGHT / 2, WIDTH, HEIGHT / 2);
    return canvas.toDataURL();
}

/** The person's mask, as the platform gives it: 255 for the background. */
function personMask(): ICallVisionMask {
    const scale = WIDTH / MASK_WIDTH;
    const data = new Uint8Array(MASK_WIDTH * MASK_HEIGHT).fill(255);
    for (let y = 0; y < MASK_HEIGHT; y++) {
        for (let x = 0; x < MASK_WIDTH; x++) {
            const fx = x * scale;
            const fy = y * scale;
            if (
                fx >= PERSON.x &&
                fx < PERSON.x + PERSON.width &&
                fy >= PERSON.y &&
                fy < PERSON.y + PERSON.height
            ) {
                data[y * MASK_WIDTH + x] = 0;
            }
        }
    }
    return { data, height: MASK_HEIGHT, width: MASK_WIDTH };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * A platform's vision: masks after `delay` ms (never with `Infinity`), the
 * face given, or failing.
 */
function fakeVision({
    delay = 0,
    face = null,
    fails = false,
}: { delay?: number; face?: IFaceBox | null; fails?: boolean } = {}) {
    const frames: ICallVisionFrame[] = [];
    const vision = {
        dispose: fn(),
        findFace: fn((frame: ICallVisionFrame) => {
            frames.push(frame);
            return Promise.resolve(face);
        }),
        segment: fn(async (frame: ICallVisionFrame) => {
            frames.push(frame);
            if (fails) throw new Error('Vision failed');
            if (delay === Infinity) return new Promise<never>(() => undefined);
            await sleep(delay);
            return personMask();
        }),
    } satisfies ICallVision;
    return { frames, vision };
}

/** MediaPipe's place, in the tests: records what it is asked. */
function fakeDefault() {
    const load = fn(() => Promise.resolve());
    const frame = fn();
    const createDefault = fn((): ICallFinder => ({
        compose: () => null,
        dispose: () => undefined,
        frame,
        load,
        synced: false,
    }));
    return { createDefault, frame, load };
}

/**
 * The processed video, as shown: the color at a point of it now (black
 * while nothing was drawn).
 */
function watch(output: MediaStreamTrack, root: HTMLElement) {
    const video = document.createElement('video');
    // Not waited for: nothing may be drawn for a while. In the page, or
    // it doesn't play.
    video.autoplay = true;
    video.muted = true;
    video.srcObject = new MediaStream([output]);
    root.append(video);
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    return (x: number, y: number): Color => {
        context.drawImage(video, 0, 0, WIDTH, HEIGHT);
        const [r, g, b] = context.getImageData(x, y, 1, 1).data;
        return [r, g, b];
    };
}

/** Whether a color is near another (video coding moves them a little). */
const near = (color: Color, expected: Color) =>
    color.every((c, i) => Math.abs(c - expected[i]) < 40);

/** A processor on a fake camera; `stop` ends both. */
async function start(
    processing: IVideoProcessing,
    options: Parameters<typeof VideoEffectsProcessor.create>[2],
) {
    const cam = camera();
    const processor = await VideoEffectsProcessor.create(
        cam.track,
        processing,
        options,
    );
    return {
        processor,
        stop: () => {
            processor.stop();
            cam.stop();
        },
    };
}

const OVER_AN_IMAGE: IVideoProcessing = {
    background: { imageURL: imageURL(), kind: 'image' },
    centered: false,
};

const meta: Meta = {
    render: () => <div />,
    title: 'Lib/VideoEffectsProcessor',
};

export default meta;
type Story = StoryObj;

/**
 * The platform's masks come late: the person over the image once one
 * came, and never the raw camera before (it would show the background).
 * The platform gets the frame small, RGBA, rows from the top.
 */
export const MasksThatComeLate: Story = {
    play: async ({ canvasElement }) => {
        const { frames, vision } = fakeVision({ delay: 150 });
        const fallback = fn();
        const { processor, stop } = await start(OVER_AN_IMAGE, {
            createDefault: fakeDefault().createDefault,
            onFallback: fallback,
            vision: () => Promise.resolve(vision),
        });
        try {
            await expect(processor.finding).toBe('platform');
            const at = watch(processor.output, canvasElement);
            // Before the first mask: never the camera's own background.
            for (let i = 0; i < 5; i++) {
                await expect(near(at(200, 20), GREEN)).toBe(false);
                await sleep(20);
            }
            // Synced, a frame shows when its mask comes (150 ms here): slow
            // on a busy machine.
            await waitFor(() => expect(near(at(200, 20), WHITE)).toBe(true), {
                timeout: 6000,
            });
            await expect(near(at(80, 60), RED)).toBe(true);
            await expect(fallback).not.toHaveBeenCalled();
            // The frame it got.
            const { data, height, width } = frames[0];
            await expect([width, height]).toEqual([
                SAMPLE_WIDTH,
                SAMPLE_HEIGHT,
            ]);
            await expect(data).toHaveLength(width * height * 4);
            const pixel = (x: number, y: number) => [
                ...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4),
            ];
            await expect(pixel(300, 5)).toEqual([0, 255, 0, 255]);
            await expect(pixel(300, height - 5)).toEqual([0, 0, 255, 255]);
            // One mask awaited at a time.
            const asked = vision.segment.mock.calls.length;
            await expect(asked).toBeLessThan(30);
        } finally {
            stop();
        }
    },
};

/**
 * No mask ever comes: the raw camera is never shown, and after a while
 * MediaPipe takes over, told once.
 */
export const MasksThatNeverCome: Story = {
    play: async ({ canvasElement }) => {
        const { vision } = fakeVision({ delay: Infinity });
        const mediaPipe = fakeDefault();
        const fallback = fn();
        const { processor, stop } = await start(OVER_AN_IMAGE, {
            createDefault: mediaPipe.createDefault,
            onFallback: fallback,
            vision: () => Promise.resolve(vision),
        });
        try {
            const at = watch(processor.output, canvasElement);
            await expect(vision.segment).toHaveBeenCalledTimes(0);
            await waitFor(() => expect(vision.segment).toHaveBeenCalled());
            await expect(near(at(200, 20), GREEN)).toBe(false);
            await waitFor(() => expect(fallback).toHaveBeenCalledOnce(), {
                timeout: ANSWER_TIMEOUT_MS + 2000,
            });
            await expect(vision.segment).toHaveBeenCalledOnce();
            await expect(vision.dispose).toHaveBeenCalledOnce();
            await expect(processor.finding).toBe('default');
            await expect(mediaPipe.load).toHaveBeenCalledWith({
                face: false,
                person: true,
            });
            await waitFor(() => expect(mediaPipe.frame).toHaveBeenCalled());
            await expect(near(at(200, 20), GREEN)).toBe(false);
            await sleep(200);
            await expect(fallback).toHaveBeenCalledOnce();
        } finally {
            stop();
        }
    },
};

/**
 * Kept centered: the face the platform finds, at most every 100 ms, and
 * the frame zoomed around it. No background: no mask asked for.
 */
export const CentersOnTheFace: Story = {
    play: async ({ canvasElement }) => {
        // Small, near the top left: zoomed in as far as it goes.
        const face = { height: 0.15, width: 0.1, x: 0.15, y: 0.15 };
        const { vision } = fakeVision({ face });
        const { processor, stop } = await start(
            { background: null, centered: true },
            {
                createDefault: fakeDefault().createDefault,
                vision: () => Promise.resolve(vision),
            },
        );
        try {
            const at = watch(processor.output, canvasElement);
            const startedAt = performance.now();
            // The middle of the frame is green and blue; of the face, red.
            await waitFor(
                () => expect(near(at(WIDTH / 2, HEIGHT / 2), RED)).toBe(true),
                { timeout: 3000 },
            );
            const elapsed = performance.now() - startedAt;
            const asked = vision.findFace.mock.calls.length;
            await expect(asked).toBeGreaterThan(0);
            await expect(asked).toBeLessThanOrEqual(
                Math.ceil(elapsed / 100) + 1,
            );
            await expect(vision.segment).not.toHaveBeenCalled();
        } finally {
            stop();
        }
    },
};

/** The platform's vision doesn't load: MediaPipe, told once. */
export const FallsBackWhenItDoesNotLoad: Story = {
    play: async () => {
        const mediaPipe = fakeDefault();
        const fallback = fn();
        const { processor, stop } = await start(OVER_AN_IMAGE, {
            createDefault: mediaPipe.createDefault,
            onFallback: fallback,
            vision: () => Promise.reject(new Error('no Neural Engine')),
        });
        try {
            await expect(processor.finding).toBe('default');
            await expect(fallback).toHaveBeenCalledOnce();
            // Loaded once, not again by the fallback.
            await expect(mediaPipe.load).toHaveBeenCalledOnce();
            await expect(mediaPipe.load).toHaveBeenCalledWith({
                face: false,
                person: true,
            });
            // Another processing: not told again.
            await processor.setProcessing({ ...OVER_AN_IMAGE, centered: true });
            await expect(fallback).toHaveBeenCalledOnce();
            await expect(mediaPipe.createDefault).toHaveBeenCalledOnce();
        } finally {
            stop();
        }
    },
};

/** The platform's vision fails during the call: MediaPipe, told once. */
export const FallsBackWhenItFails: Story = {
    play: async () => {
        const { vision } = fakeVision({ fails: true });
        const mediaPipe = fakeDefault();
        const fallback = fn();
        const { processor, stop } = await start(OVER_AN_IMAGE, {
            createDefault: mediaPipe.createDefault,
            onFallback: fallback,
            vision: () => Promise.resolve(vision),
        });
        try {
            await expect(processor.finding).toBe('platform');
            await waitFor(() => expect(processor.finding).toBe('default'));
            await expect(fallback).toHaveBeenCalledOnce();
            await expect(fallback.mock.calls[0][0]).toEqual(
                new Error('Vision failed'),
            );
            await waitFor(() => expect(mediaPipe.frame).toHaveBeenCalled());
        } finally {
            stop();
        }
    },
};

/**
 * A camera whose person (a red square on green) moves across the frame,
 * fast: 6 pixels each animation frame.
 */
function movingCamera(): { stop: () => void; track: MediaStreamTrack } {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d')!;
    let running = true;
    let x = 0;
    const paint = () => {
        if (!running) return;
        context.fillStyle = '#0f0';
        context.fillRect(0, 0, WIDTH, HEIGHT);
        context.fillStyle = '#f00';
        context.fillRect(x, 50, 60, 80);
        x = (x + 6) % (WIDTH - 60);
        requestAnimationFrame(paint);
    };
    paint();
    const track = canvas.captureStream(30).getVideoTracks()[0];
    return {
        stop: () => {
            running = false;
            track.stop();
        },
        track,
    };
}

/**
 * A platform that finds the person in the very frame it is given (its red
 * pixels), answering after `delay` ms; counts how many masks are awaited
 * at once.
 */
function exactVision(delay: number, sync?: boolean) {
    let waiting = 0;
    let most = 0;
    const vision = {
        findFace: fn(() => Promise.resolve(null)),
        segment: fn(async ({ data, height, width }: ICallVisionFrame) => {
            most = Math.max(most, ++waiting);
            const maskHeight = Math.round((MASK_WIDTH * height) / width);
            const mask = new Uint8Array(MASK_WIDTH * maskHeight).fill(255);
            for (let y = 0; y < maskHeight; y++) {
                for (let x = 0; x < MASK_WIDTH; x++) {
                    const sx = Math.floor((x * width) / MASK_WIDTH);
                    const sy = Math.floor((y * height) / maskHeight);
                    const at = (sy * width + sx) * 4;
                    if (data[at] > 200 && data[at + 1] < 80) {
                        mask[y * MASK_WIDTH + x] = 0;
                    }
                }
            }
            await sleep(delay);
            waiting--;
            return { data: mask, height: maskHeight, width: MASK_WIDTH };
        }),
        sync,
    } satisfies ICallVision;
    return { most: () => most, vision };
}

/**
 * Over a moment of the moving camera, the most pixels of the person's row
 * where the frame's own background (green) shows through the person's
 * mask, and whether the person (red) was seen.
 */
async function misplaced(sync: boolean | undefined, root: HTMLElement) {
    const cam = movingCamera();
    const { most, vision } = exactVision(20, sync);
    const processor = await VideoEffectsProcessor.create(
        cam.track,
        OVER_AN_IMAGE,
        {
            createDefault: fakeDefault().createDefault,
            vision: () => Promise.resolve(vision),
        },
    );
    try {
        const video = document.createElement('video');
        video.autoplay = true;
        video.muted = true;
        video.srcObject = new MediaStream([processor.output]);
        root.append(video);
        const canvas = document.createElement('canvas');
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        const context = canvas.getContext('2d', {
            willReadFrequently: true,
        })!;
        let worst = 0;
        let seen = false;
        for (let i = 0; i < 40; i++) {
            await sleep(25);
            context.drawImage(video, 0, 0, WIDTH, HEIGHT);
            const row = context.getImageData(0, 90, WIDTH, 1).data;
            let green = 0;
            for (let x = 0; x < WIDTH; x++) {
                const color: Color = [
                    row[x * 4],
                    row[x * 4 + 1],
                    row[x * 4 + 2],
                ];
                if (near(color, GREEN)) green++;
                if (near(color, RED)) seen = true;
            }
            worst = Math.max(worst, green);
        }
        return { mostAwaited: most(), seen, worst };
    } finally {
        processor.stop();
        cam.stop();
    }
}

/**
 * Synced (the default for a platform): each frame is drawn with its own
 * mask, so the person's edges stay on them however fast they move: the
 * frame's background never shows through. One mask awaited at a time.
 */
export const DrawsEachFrameWithItsOwnMask: Story = {
    play: async ({ canvasElement }) => {
        const { mostAwaited, seen, worst } = await misplaced(
            undefined,
            canvasElement,
        );
        await expect(seen).toBe(true);
        await expect(worst).toBeLessThanOrEqual(3);
        await expect(mostAwaited).toBe(1);
    },
};

/**
 * Not synced: the newest frame with the last mask, which trails behind
 * the moving person (what synced drawing fixes).
 */
export const TrailsWhenNotSynced: Story = {
    play: async ({ canvasElement }) => {
        const { seen, worst } = await misplaced(false, canvasElement);
        await expect(seen).toBe(true);
        await expect(worst).toBeGreaterThan(3);
    },
};

/**
 * The frame read back is given to the platform as soon as the GPU has
 * it, not on the next camera frame (here 300 ms later).
 */
export const SendsAFrameOnceReadBack: Story = {
    play: async () => {
        const canvas = document.createElement('canvas');
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        const context = canvas.getContext('2d')!;
        const paints: number[] = [];
        const paint = () => {
            context.fillStyle = paints.length % 2 ? '#0f0' : '#0e0';
            context.fillRect(0, 0, WIDTH, HEIGHT);
            paints.push(performance.now());
        };
        paint();
        const timer = setInterval(paint, 300);
        const track = canvas.captureStream(30).getVideoTracks()[0];
        const asked: number[] = [];
        const { vision } = fakeVision();
        vision.segment.mockImplementation(() => {
            asked.push(performance.now());
            return Promise.resolve(personMask());
        });
        const processor = await VideoEffectsProcessor.create(
            track,
            OVER_AN_IMAGE,
            {
                createDefault: fakeDefault().createDefault,
                vision: () => Promise.resolve(vision),
            },
        );
        try {
            await waitFor(() => expect(asked.length).toBeGreaterThan(2), {
                timeout: 3000,
            });
            for (const at of asked) {
                // The camera frame it came from: the last painted before.
                const painted = paints.filter((p) => p <= at).at(-1)!;
                // Well before the next (300 ms later), even on a busy machine.
                await expect(at - painted).toBeLessThan(250);
            }
        } finally {
            clearInterval(timer);
            processor.stop();
            track.stop();
        }
    },
};
