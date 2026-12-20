import type { IFaceBox } from '@busypeople/lib/media/framing';
import {
    CallCompositor,
    type CompositorBackground,
} from '@busypeople/ui/lib/call-compositor';

/** A frame for a platform's vision: RGBA, rows from the top. */
export interface ICallVisionFrame {
    /**
     * `width × height × 4` bytes. `segment` and `findFace` may get the
     * same frame: copy it rather than transfer its buffer.
     */
    data: Uint8Array;
    height: number;
    width: number;
}

/**
 * Where the person is: one byte a pixel, how sure it is background (255:
 * sure), rows from the top. MediaPipe's first confidence mask, as bytes.
 */
export interface ICallVisionMask {
    /** `width × height` bytes. */
    data: Uint8Array;
    height: number;
    width: number;
}

/**
 * A platform's own way of finding the person and the face in the camera's
 * frames (the desktop app's, on the Neural Engine), in place of MediaPipe.
 * It gets a small frame (384 pixels wide, its height following the
 * camera's) as soon as the GPU has it, and answers asynchronously. A
 * rejection, or no answer for 2 seconds, ends it for the call: MediaPipe
 * takes over.
 */
export interface ICallVision {
    /** Frees what it holds; called when the camera's effects stop. */
    dispose?(): void;
    /**
     * The largest face of the frame, as shares of it from its top left;
     * null when there is none. Asked at most every 100 ms.
     */
    findFace(frame: ICallVisionFrame): Promise<IFaceBox | null>;
    /**
     * Where the person is in the frame (any size; 256 pixels wide works
     * well), or null to keep the last mask. One is asked at a time.
     */
    segment(frame: ICallVisionFrame): Promise<ICallVisionMask | null>;
    /**
     * Each frame is held back until its mask came, and drawn with it: the
     * person's edges are where they are in that frame, and the video is
     * as late as a mask takes (default). False: the newest frame is drawn
     * with the last mask, which trails behind a moving person.
     */
    sync?: boolean;
}

/** Loads a platform's vision; rejects when it can't run. */
export type CallVisionLoader = () => Promise<ICallVision>;

/** What a frame needs found: the person (a background), the face. */
export interface IFinderNeeds {
    face: boolean;
    person: boolean;
}

/**
 * Finds the person and the face in the camera's frames, for
 * `VideoEffectsProcessor`: MediaPipe in the page by default, or a
 * platform's own (`PlatformFinder`). The face goes to the processor
 * through the `onFace` it was made with.
 */
export interface ICallFinder {
    /**
     * The person over the background, on a canvas to copy at once; null
     * when there is nothing to draw (no mask yet, or, synced, no new frame
     * with its mask).
     */
    compose(
        video: HTMLVideoElement,
        width: number,
        height: number,
        background: CompositorBackground,
    ): HTMLCanvasElement | null;
    dispose(): void;
    /**
     * One camera frame: the mask updated, now or a little later, and the
     * face looked for, now and then.
     */
    frame(video: HTMLVideoElement, now: number, needs: IFinderNeeds): void;
    /** Loads what `needs` asks for; rejects when it can't run. */
    load(needs: IFinderNeeds): Promise<void>;
    /**
     * Frames are held back for their masks (see `ICallVision.sync`): the
     * processor draws only when told (`onMask`), with `compose`.
     */
    readonly synced: boolean;
}

/** Called with the face found (null: none), and when. */
export type FaceListener = (face: IFaceBox | null, at: number) => void;

/** The width of the frame given to the platform (its height follows). */
export const SAMPLE_WIDTH = 384;
/** How often the face is looked for, in milliseconds. */
export const FACE_EVERY_MS = 100;
/** An answer this late, in milliseconds, means the platform failed. */
export const ANSWER_TIMEOUT_MS = 2_000;
/** How often the read-back is checked for, in milliseconds. */
const READBACK_POLL_MS = 2;
/**
 * Synced, what a mask keeps of the last one 33 ms before: much where the
 * picture is still (accessories and furniture don't flicker), little where
 * it moves (the edges stay on the frame's own).
 */
const SYNC_MASK_MEMORY = { moving: 0.2, still: 0.8 };

/** What a platform finder tells the processor. */
interface IPlatformFinderEvents {
    /** A face, or none. */
    onFace: FaceListener;
    /** It failed: told once, then it does nothing more. */
    onFail: (error: unknown) => void;
    /** Synced: a frame and its mask are in, to `compose` and show now. */
    onMask?: () => void;
}

/**
 * A platform's vision behind `ICallFinder`: each frame goes to the GPU, a
 * small copy is read back without waiting (one at a time) and given to
 * the platform as soon as it's there; masks are applied as they come.
 * Synced (the default), the frame read back is held and drawn with its own
 * mask when it comes; meanwhile the next frames are skipped and the last
 * drawn stays. A failure (a rejection, a wrong mask, no answer in time,
 * the GPU reset) is told once to `onFail`, and the finder does nothing
 * more.
 */
export class PlatformFinder implements ICallFinder {
    get synced(): boolean {
        return this.sync && !this.failed;
    }

    // When the face was last asked for; whether an answer is awaited.
    private faceAsked = -Infinity;
    private faceWaiting = false;
    private failed = false;
    // Synced: a frame is held for its mask, since when; its mask came.
    private heldAt = -Infinity;
    private holding = false;
    private maskAsked = -Infinity;
    private maskWaiting = false;
    private needs: IFinderNeeds = { face: false, person: false };
    private own: CallCompositor | null = null;
    // A read-back is awaited, checked on a timer, since when.
    private polling: null | ReturnType<typeof setTimeout> = null;
    private readbackAt = -Infinity;
    private ready = false;
    private readonly sync: boolean;

    constructor(
        private readonly vision: ICallVision,
        private readonly events: IPlatformFinderEvents,
    ) {
        this.sync = vision.sync ?? true;
    }

    compose(
        video: HTMLVideoElement,
        width: number,
        height: number,
        background: CompositorBackground,
    ): HTMLCanvasElement | null {
        const { own } = this;
        if (this.failed || !own || own.lost || !own.ready) return null;
        if (this.sync && this.needs.person) {
            // The held frame, once, with its mask.
            if (!this.ready) return null;
            this.ready = false;
            return own.drawHeld(background) ? own.canvas : null;
        }
        own.draw(video, width, height, background);
        return own.canvas;
    }

    dispose() {
        this.failed = true;
        this.stopPolling();
        this.own?.dispose();
        this.own = null;
        this.vision.dispose?.();
    }

    frame(video: HTMLVideoElement, now: number, needs: IFinderNeeds) {
        const { own } = this;
        if (this.failed || !own) return;
        if (own.lost) {
            this.fail(new Error('the GPU was reset'));
            return;
        }
        const late = (asked: number, waiting: boolean) =>
            waiting && now - asked > ANSWER_TIMEOUT_MS;
        if (
            late(this.maskAsked, this.maskWaiting) ||
            late(this.faceAsked, this.faceWaiting) ||
            late(this.heldAt, this.holding) ||
            late(this.readbackAt, this.polling !== null)
        ) {
            this.fail(new Error('no answer in time'));
            return;
        }
        this.needs = needs;
        own.findStray();
        const hold = this.sync && needs.person;
        // Synced: the held frame waits for its mask, the newer ones go.
        if (hold && this.holding) return;
        const { videoHeight, videoWidth } = video;
        const asked = own.sample(
            video,
            SAMPLE_WIDTH,
            Math.max(1, Math.round((SAMPLE_WIDTH * videoHeight) / videoWidth)),
            hold ? { height: videoHeight, width: videoWidth } : undefined,
        );
        if (!asked) return;
        if (hold) {
            this.holding = true;
            this.heldAt = now;
        }
        this.readbackAt = now;
        this.poll();
    }

    load(): Promise<void> {
        // Its own canvas: nothing else draws there.
        this.own ??= new CallCompositor(document.createElement('canvas'));
        return Promise.resolve();
    }

    // Gives a small frame to the platform: its mask unless one is awaited,
    // its face every `FACE_EVERY_MS`.
    private ask(sample: ICallVisionFrame) {
        const now = performance.now();
        const { needs } = this;
        if (needs.person && !this.maskWaiting) {
            this.maskWaiting = true;
            this.maskAsked = now;
            this.vision
                .segment(sample)
                .then((mask) => this.onMask(mask), this.fail);
        } else if (this.holding) {
            // No mask for this frame: let the next one through.
            this.holding = false;
        }
        if (
            needs.face &&
            !this.faceWaiting &&
            now - this.faceAsked >= FACE_EVERY_MS
        ) {
            this.faceWaiting = true;
            this.faceAsked = now;
            this.vision.findFace(sample).then((face) => {
                this.faceWaiting = false;
                if (!this.failed) this.events.onFace(face, performance.now());
            }, this.fail);
        }
    }

    private readonly fail = (error: unknown) => {
        if (this.failed) return;
        this.failed = true;
        this.stopPolling();
        this.events.onFail(error);
    };

    // A mask came: applied at once; synced, its frame is shown now.
    private onMask(mask: ICallVisionMask | null) {
        this.maskWaiting = false;
        const { own } = this;
        if (this.failed || !own) return;
        if (mask) {
            if (mask.data.length !== mask.width * mask.height) {
                this.fail(
                    new Error(
                        `a ${mask.width}×${mask.height} mask of ${mask.data.length} bytes`,
                    ),
                );
                return;
            }
            own.updateBytes(mask.data, mask.width, mask.height, {
                memory: this.sync ? SYNC_MASK_MEMORY : undefined,
            });
        }
        if (!this.holding) return;
        this.holding = false;
        // With the last mask when this one was kept (null).
        if (own.ready) {
            this.ready = true;
            this.events.onMask?.();
        }
    }

    // The read-back, given to the platform as soon as the GPU has it, not
    // on the next camera frame.
    private poll() {
        if (this.polling || this.failed) return;
        const check = () => {
            this.polling = null;
            if (this.failed || !this.own) return;
            const sample = this.own.takeSample();
            if (sample) {
                this.ask(sample);
            } else {
                this.polling = setTimeout(check, READBACK_POLL_MS);
            }
        };
        check();
    }

    private stopPolling() {
        if (this.polling) clearTimeout(this.polling);
        this.polling = null;
    }
}
