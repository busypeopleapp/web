import { type BlurLevel, blurRadius } from '@busypeople/lib/chats/call-setup';
import {
    easeFraming,
    frameFace,
    FULL_FRAME,
    framingRect,
    type IFraming,
} from '@busypeople/lib/media/framing';
import {
    CallCompositor,
    type CompositorBackground,
    createSharedCanvas,
} from '@busypeople/ui/lib/call-compositor';
import {
    type CallVisionLoader,
    FACE_EVERY_MS,
    type FaceListener,
    type ICallFinder,
    type IFinderNeeds,
    PlatformFinder,
} from '@busypeople/ui/lib/call-vision';

import type { FaceDetector, ImageSegmenter } from '@mediapipe/tasks-vision';

/**
 * What the processor draws behind the person: their background blurred,
 * or an image (an object or asset URL).
 */
export type VideoEffect =
    { imageURL: string; kind: 'image' } | { kind: 'blur'; level: BlurLevel };

/**
 * What is done to the camera: a background behind the person (or none),
 * and whether the face is kept centered.
 */
export interface IVideoProcessing {
    background: null | VideoEffect;
    centered: boolean;
}

/** Without a face this long, the whole frame comes back. */
const FACE_LOST_MS = 1_500;

/** Frames a second the processed video is sent at. */
const FRAME_RATE = 30;

/** The GPU reset and the segmenter not loading: tried again after this. */
const RELOAD_MS = 3_000;

/** The width of the frame the segmenter reads (its height follows). */
const SEGMENT_WIDTH = 384;

interface ISegmenter {
    canvas: HTMLCanvasElement;
    segmenter: ImageSegmenter;
}

/**
 * The segmenter, loaded once for the page and only when an effect is first
 * used: the MediaPipe runtime (about 15 MB of WebAssembly) and the
 * multi-class selfie model (about 16 MB: hair, face, body, clothes and
 * accessories apart from the background, so chairs stay background), both
 * served by the app itself. Its masks are textures of `canvas`'s WebGL
 * context, where the frames are composed.
 */
let segmenter: null | Promise<ISegmenter> = null;
/** The face detector (about 230 KB), loaded the first time it is needed. */
let faceDetector: null | Promise<FaceDetector> = null;

/**
 * MediaPipe: its code without the usage statistics it sends to Google (see
 * `scripts/patch-mediapipe.ts`), never `@mediapipe/tasks-vision` itself,
 * and its WebAssembly.
 */
async function runtime() {
    const [vision, loader, binary] = await Promise.all([
        import('@busypeople/ui/assets/call-effects/vision_bundle.mjs'),
        import('@mediapipe/tasks-vision/vision_wasm_internal.js?url'),
        import('@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'),
    ]);
    return {
        fileset: {
            wasmBinaryPath: binary.default,
            wasmLoaderPath: loader.default,
        },
        vision,
    };
}

async function loadFaceDetector(): Promise<FaceDetector> {
    const [{ fileset, vision }, model] = await Promise.all([
        runtime(),
        import('@busypeople/ui/assets/call-effects/blaze_face_short_range.tflite?url'),
    ]);
    const create = (delegate: 'CPU' | 'GPU') =>
        vision.FaceDetector.createFromOptions(fileset, {
            baseOptions: { delegate, modelAssetPath: model.default },
            minDetectionConfidence: 0.5,
            runningMode: 'VIDEO',
        });
    return create('GPU').catch(() => create('CPU'));
}

function getFaceDetector(): Promise<FaceDetector> {
    faceDetector ??= loadFaceDetector().catch((err: unknown) => {
        faceDetector = null;
        throw err;
    });
    return faceDetector;
}

async function loadSegmenter(): Promise<ISegmenter> {
    const [{ fileset, vision }, model] = await Promise.all([
        runtime(),
        import('@busypeople/ui/assets/call-effects/selfie_multiclass_256x256.tflite?url'),
    ]);
    const canvas = createSharedCanvas();
    // The GPU only: on the CPU, a frame takes over 100 ms, even on a fast
    // computer.
    const created = await vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { delegate: 'GPU', modelAssetPath: model.default },
        canvas,
        outputCategoryMask: false,
        outputConfidenceMasks: true,
        runningMode: 'VIDEO',
    });
    // The GPU reset (a driver update, a sleep…): loaded again when needed.
    canvas.addEventListener('webglcontextlost', () => {
        segmenter = null;
    });
    return { canvas, segmenter: created };
}

function getSegmenter(): Promise<ISegmenter> {
    segmenter ??= loadSegmenter().catch((err: unknown) => {
        segmenter = null;
        throw err;
    });
    return segmenter;
}

/** Whether this browser can run effects: a canvas it can stream. */
export function canRunEffects(): boolean {
    return (
        typeof document !== 'undefined' &&
        typeof HTMLCanvasElement !== 'undefined' &&
        'captureStream' in HTMLCanvasElement.prototype
    );
}

/**
 * MediaPipe in the page, behind `ICallFinder`: the default. Each frame is
 * drawn small on a canvas; the segmenter reads it on the GPU, in the
 * compositor's WebGL context, and the face detector a few times a second.
 */
class MediaPipeFinder implements ICallFinder {
    // Its masks are on the frame they're drawn over already.
    readonly synced = false;

    private faceDetector: FaceDetector | null = null;
    // When the face was last looked for.
    private faceLooked = -Infinity;
    // Draws the person over the background, on the segmenter's canvas.
    private own: CallCompositor | null = null;
    private running = true;
    // The frame as the models get it, small.
    private readonly segment = document.createElement('canvas');
    private readonly segmentCtx: CanvasRenderingContext2D;
    private segmenter: ImageSegmenter | null = null;

    constructor(private readonly onFace: FaceListener) {
        this.segmentCtx = this.segment.getContext('2d', {
            willReadFrequently: false,
        })!;
    }

    compose(
        video: HTMLVideoElement,
        width: number,
        height: number,
        background: CompositorBackground,
    ): HTMLCanvasElement | null {
        const { own } = this;
        if (!own?.ready) return null;
        own.draw(video, width, height, background);
        return own.canvas;
    }

    dispose() {
        this.running = false;
        this.own?.dispose();
        this.own = null;
        this.segmenter = null;
    }

    frame(video: HTMLVideoElement, now: number, needs: IFinderNeeds) {
        this.shrink(video);
        // Before the segmenter: the face is read back from the GPU, and
        // would wait for the segmenter's work too.
        if (needs.face && this.faceDetector) {
            this.findFace(this.faceDetector, now);
        }
        const { own, segmenter } = this;
        if (!needs.person || !own || !segmenter) return;
        if (own.lost) {
            this.reload();
            return;
        }
        own.findStray();
        this.segmentFrame(segmenter, own, now);
    }

    async load(needs: IFinderNeeds) {
        if (needs.person && !this.segmenter) await this.loadSegmenter();
        if (needs.face && !this.faceDetector) {
            this.faceDetector = await getFaceDetector();
        }
    }

    // Where the face is, now and then.
    private findFace(detector: FaceDetector, now: number) {
        if (now - this.faceLooked < FACE_EVERY_MS) return;
        this.faceLooked = now;
        const { segment } = this;
        let box;
        try {
            // The largest face: the one closest to the camera.
            box = detector
                .detectForVideo(segment, now)
                .detections.map((d) => d.boundingBox)
                .filter((b) => !!b)
                .sort((a, b) => b.width * b.height - a.width * a.height)[0];
        } catch {
            return;
        }
        this.onFace(
            box
                ? {
                      height: box.height / segment.height,
                      width: box.width / segment.width,
                      x: box.originX / segment.width,
                      y: box.originY / segment.height,
                  }
                : null,
            now,
        );
    }

    private async loadSegmenter() {
        const { canvas, segmenter } = await getSegmenter();
        if (!this.running) return;
        this.own = new CallCompositor(canvas);
        this.segmenter = segmenter;
    }

    // The GPU was reset: the segmenter again. Not at once when it fails.
    private reload() {
        this.own = null;
        this.segmenter = null;
        this.loadSegmenter().catch(() => {
            if (this.running) setTimeout(() => this.reload(), RELOAD_MS);
        });
    }

    // Who is the person: the mask, updated. A frame the segmenter misses
    // keeps the last one (the raw frame would flash the background).
    private segmentFrame(
        segmenter: ImageSegmenter,
        compositor: CallCompositor,
        now: number,
    ) {
        try {
            // The masks last as long as this call: nothing to free.
            segmenter.segmentForVideo(this.segment, now, (result) => {
                // The first mask is the background's: the person is the rest.
                const background = result.confidenceMasks?.[0];
                if (!background) return;
                compositor.update(
                    background.getAsWebGLTexture(),
                    background.width,
                    background.height,
                );
            });
        } catch {
            // The last mask stays.
        }
    }

    // The frame, small, for the models: they work at 256 pixels or less.
    private shrink(video: HTMLVideoElement) {
        const { segment, segmentCtx } = this;
        const segmentHeight = Math.max(
            1,
            Math.round((SEGMENT_WIDTH * video.videoHeight) / video.videoWidth),
        );
        if (
            segment.width !== SEGMENT_WIDTH ||
            segment.height !== segmentHeight
        ) {
            segment.width = SEGMENT_WIDTH;
            segment.height = segmentHeight;
        }
        segmentCtx.drawImage(video, 0, 0, segment.width, segment.height);
    }
}

/** How a processor finds the person and the face. */
export interface IVideoEffectsOptions {
    /**
     * Makes the default finder, MediaPipe's; for tests.
     *
     * @defaultValue a `MediaPipeFinder`.
     */
    createDefault?: (onFace: FaceListener) => ICallFinder;
    /**
     * The platform failed to load its vision, or failed during the call:
     * MediaPipe took over. Called once, with why, to log it.
     */
    onFallback?: (error: unknown) => void;
    /**
     * Loads the platform's own vision (`ITransport.callVision`), used in
     * place of MediaPipe. None: MediaPipe.
     */
    vision?: CallVisionLoader;
}

/**
 * A camera, processed: with a background, each frame is segmented (who is
 * the person) and drawn over a blurred copy of itself or an image; kept
 * centered, the face is found a few times a second and the frame cropped
 * and zoomed smoothly around it. The canvas's video is the `output` track,
 * sent in the camera's place. Switching camera or processing keeps the
 * same output track.
 *
 * The person and the face are found by MediaPipe in the page, or by the
 * platform's own vision when it gives one (`options.vision`); when that
 * fails, MediaPipe takes over for the rest of the call. Until a mask
 * comes, the last frame stays: never the raw one, which would show the
 * background.
 */
export class VideoEffectsProcessor {
    /** The processed video, to send and show. */
    readonly output: MediaStreamTrack;

    /** Who finds the person and the face now. */
    get finding(): 'default' | 'platform' {
        return this.finder instanceof PlatformFinder ? 'platform' : 'default';
    }

    private readonly canvas = document.createElement('canvas');
    private readonly ctx: CanvasRenderingContext2D;
    // When the face was last seen.
    private faceSeen = -Infinity;
    // The platform's vision failed: MediaPipe from then on.
    private fellBack = false;
    private finder: ICallFinder | null = null;
    // What is shown now, and where it heads.
    private framing: IFraming = FULL_FRAME;
    private framingTarget: IFraming = FULL_FRAME;
    private image: HTMLImageElement | null = null;
    private input: MediaStreamTrack;
    private lastTime = -1;
    private readonly options: IVideoEffectsOptions;
    private processing: IVideoProcessing;
    private running = true;
    private readonly video = document.createElement('video');

    private constructor(
        input: MediaStreamTrack,
        processing: IVideoProcessing,
        options: IVideoEffectsOptions,
    ) {
        this.input = input;
        this.processing = processing;
        this.options = options;
        this.ctx = this.canvas.getContext('2d')!;
        const settings = input.getSettings();
        this.resize(settings.width ?? 1280, settings.height ?? 720);
        this.output = this.canvas.captureStream(FRAME_RATE).getVideoTracks()[0];
        this.video.muted = true;
        this.video.playsInline = true;
    }

    /**
     * A processor for a camera track, once what it needs is loaded (the
     * finder, the image). Rejects when it can't run here.
     */
    static async create(
        input: MediaStreamTrack,
        processing: IVideoProcessing,
        options: IVideoEffectsOptions = {},
    ): Promise<VideoEffectsProcessor> {
        const processor = new VideoEffectsProcessor(input, processing, options);
        try {
            await processor.setProcessing(processing);
            await processor.attach(input);
        } catch (err) {
            processor.stop();
            throw err;
        }
        processor.loop();
        return processor;
    }

    /** Another camera, same output. */
    async setInput(input: MediaStreamTrack) {
        this.input = input;
        await this.attach(input);
    }

    /** Another processing, same output (what it needs loaded first). */
    async setProcessing(processing: IVideoProcessing) {
        const { background, centered } = processing;
        const needs = { face: centered, person: !!background };
        if (needs.face || needs.person) await this.loadFinder(needs);
        if (background?.kind === 'image') {
            const image = new Image();
            image.decoding = 'async';
            image.src = background.imageURL;
            await image.decode();
            this.image = image;
        } else {
            this.image = null;
        }
        if (!centered) this.framingTarget = FULL_FRAME;
        this.processing = processing;
    }

    /** Stops drawing; the output track ends. The input is left as is. */
    stop() {
        this.running = false;
        this.output.stop();
        this.video.srcObject = null;
        this.finder?.dispose();
        this.finder = null;
    }

    private async attach(input: MediaStreamTrack) {
        this.video.srcObject = new MediaStream([input]);
        await this.video.play().catch(() => undefined);
    }

    // The frame with its background, on the finder's canvas; null until a
    // mask came (synced: until a frame and its mask came).
    private compose(background: VideoEffect): HTMLCanvasElement | null {
        const { finder, video } = this;
        if (!finder) return null;
        const { videoHeight: height, videoWidth: width } = video;
        return finder.compose(
            video,
            width,
            height,
            background.kind === 'image' && this.image
                ? { image: this.image, kind: 'image' }
                : {
                      kind: 'blur',
                      radius: blurRadius(
                          background.kind === 'blur' ? background.level : 2,
                          height,
                      ),
                  },
        );
    }

    // MediaPipe's finder.
    private createDefault(): ICallFinder {
        return (
            this.options.createDefault?.(this.onFace) ??
            new MediaPipeFinder(this.onFace)
        );
    }

    private draw() {
        const video = this.video;
        if (video.readyState < 2 || !video.videoWidth) return;
        if (
            video.videoWidth !== this.canvas.width ||
            video.videoHeight !== this.canvas.height
        ) {
            this.resize(video.videoWidth, video.videoHeight);
        }
        // Timestamps must grow for the models' video mode.
        const now = Math.max(performance.now(), this.lastTime + 1);
        this.lastTime = now;
        const { background, centered } = this.processing;
        if (background || centered) {
            this.finder?.frame(video, now, {
                face: centered,
                person: !!background,
            });
        }

        if (!background) {
            this.show(video);
            return;
        }
        // Synced, a frame is shown when its mask comes (`onMask`).
        if (this.finder?.synced) return;
        const composed = this.compose(background);
        // Nothing to show yet, or the GPU was reset: the last frame stays,
        // never the raw one (it would show the background).
        if (composed) this.show(composed);
    }

    // The platform's vision failed: told once, and MediaPipe takes over
    // (tried again now and then while it can't load). Meanwhile the last
    // frame stays. `load`: not when the caller loads it itself.
    private fallBack(error: unknown, load = true) {
        if (this.fellBack) return;
        this.fellBack = true;
        this.options.onFallback?.(error);
        this.finder?.dispose();
        this.finder = this.createDefault();
        if (load && this.running) this.loadDefault();
    }

    // MediaPipe after a fallback, with what the processing needs.
    private loadDefault() {
        const finder = this.finder;
        const { background, centered } = this.processing;
        finder?.load({ face: centered, person: !!background }).catch(() => {
            if (this.running && finder === this.finder) {
                setTimeout(() => this.loadDefault(), RELOAD_MS);
            }
        });
    }

    // The finder, with what `needs` asks for loaded: the platform's when it
    // gives one and it loads, MediaPipe's otherwise.
    private async loadFinder(needs: IFinderNeeds) {
        const { vision } = this.options;
        if (!this.finder && vision && !this.fellBack) {
            let platform: null | PlatformFinder = null;
            try {
                platform = new PlatformFinder(await vision(), {
                    onFace: this.onFace,
                    onFail: (error) => this.fallBack(error),
                    onMask: this.onMask,
                });
                await platform.load();
                if (this.fellBack) {
                    platform.dispose();
                } else {
                    this.finder = platform;
                }
            } catch (error) {
                platform?.dispose();
                // Loaded below.
                this.fallBack(error, false);
            }
        }
        this.finder ??= this.createDefault();
        await this.finder.load(needs);
    }

    // One frame: segmented, then composed. Driven by the camera's frames
    // when the browser says when they come, else by animation frames.
    private loop() {
        const next = () => {
            if (!this.running) return;
            if ('requestVideoFrameCallback' in this.video) {
                this.video.requestVideoFrameCallback(() => {
                    this.draw();
                    next();
                });
            } else {
                requestAnimationFrame(() => {
                    this.draw();
                    next();
                });
            }
        };
        next();
    }

    // Where the face is: the framing heads around it; lost for a while,
    // back to the whole frame.
    private readonly onFace: FaceListener = (face, at) => {
        if (!this.processing.centered) return;
        if (face) {
            this.faceSeen = at;
            this.framingTarget = frameFace(face);
        } else if (at - this.faceSeen > FACE_LOST_MS) {
            this.framingTarget = FULL_FRAME;
        }
    };

    // Synced: a frame and its mask came, shown now (not on the next camera
    // frame).
    private readonly onMask = () => {
        const { background } = this.processing;
        if (!this.running || !background) return;
        const composed = this.compose(background);
        if (composed) this.show(composed);
    };

    private resize(width: number, height: number) {
        this.canvas.width = width;
        this.canvas.height = height;
    }

    // Shows a frame, as the framing says.
    private show(source: HTMLCanvasElement | HTMLVideoElement) {
        this.framing = easeFraming(this.framing, this.framingTarget);

        // What is shown of the frame, filling the output.
        const { height, width } = this.canvas;
        const rect = framingRect(this.framing, width, height);
        this.ctx.drawImage(
            source,
            rect.x,
            rect.y,
            rect.width,
            rect.height,
            0,
            0,
            width,
            height,
        );
    }
}
