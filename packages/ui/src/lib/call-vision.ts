import type { IFaceBox } from '@busypeople/lib/media/framing';
import { CallCompositor } from '@busypeople/ui/lib/call-compositor';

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
 * camera's) and answers asynchronously: a mask may come a frame or so
 * after its frame, the last one is used meanwhile. A rejection, or no
 * answer for 2 seconds, ends it for the call: MediaPipe takes over.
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
     * well), or null to keep the last mask.
     */
    segment(frame: ICallVisionFrame): Promise<ICallVisionMask | null>;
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
 * platform's own (`PlatformFinder`). The person's mask goes to
 * `compositor`; the face to the processor, through the `onFace` it was
 * made with.
 */
export interface ICallFinder {
    /**
     * Where the masks go, to draw with; null while there is none (not
     * loaded, or the GPU reset).
     */
    readonly compositor: CallCompositor | null;
    dispose(): void;
    /**
     * One camera frame: the mask updated, now or with a later frame, and
     * the face looked for, now and then.
     */
    frame(video: HTMLVideoElement, now: number, needs: IFinderNeeds): void;
    /** Loads what `needs` asks for; rejects when it can't run. */
    load(needs: IFinderNeeds): Promise<void>;
}

/** Called with the face found (null: none), and when. */
export type FaceListener = (face: IFaceBox | null, at: number) => void;

/** The width of the frame given to the platform (its height follows). */
export const SAMPLE_WIDTH = 384;
/** How often the face is looked for, in milliseconds. */
export const FACE_EVERY_MS = 100;
/** An answer this late, in milliseconds, means the platform failed. */
export const ANSWER_TIMEOUT_MS = 2_000;

/**
 * A platform's vision behind `ICallFinder`: each frame is sent to the GPU,
 * a small copy read back without waiting (one at a time) and, on a later
 * frame, given to the platform; its masks are composed as they come. A
 * failure (a rejection, a wrong mask, no answer in time, the GPU reset)
 * is told once to `onFail`, and the finder does nothing more.
 */
export class PlatformFinder implements ICallFinder {
    get compositor(): CallCompositor | null {
        const { own } = this;
        return own && !own.lost ? own : null;
    }

    // When the face was last asked for; whether an answer is awaited.
    private faceAsked = -Infinity;
    private faceWaiting = false;
    private failed = false;
    // A mask that came, for the next frame.
    private mask: ICallVisionMask | null = null;
    private maskAsked = -Infinity;
    private maskWaiting = false;
    private own: CallCompositor | null = null;

    constructor(
        private readonly vision: ICallVision,
        private readonly onFace: FaceListener,
        private readonly onFail: (error: unknown) => void,
    ) {}

    dispose() {
        this.failed = true;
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
            late(this.faceAsked, this.faceWaiting)
        ) {
            this.fail(new Error('no answer in time'));
            return;
        }
        own.findStray();
        if (this.mask) {
            const { data, height, width } = this.mask;
            this.mask = null;
            own.updateBytes(data, width, height);
        }
        // The copy asked for on an earlier frame, if it came.
        const sample = own.takeSample();
        if (sample) this.ask(sample, now, needs);
        const { videoHeight, videoWidth } = video;
        own.sample(
            video,
            SAMPLE_WIDTH,
            Math.max(1, Math.round((SAMPLE_WIDTH * videoHeight) / videoWidth)),
        );
    }

    load(): Promise<void> {
        // Its own canvas: nothing else draws there.
        this.own ??= new CallCompositor(document.createElement('canvas'));
        return Promise.resolve();
    }

    // Gives a small frame to the platform: its mask unless one is awaited,
    // its face every `FACE_EVERY_MS`.
    private ask(sample: ICallVisionFrame, now: number, needs: IFinderNeeds) {
        if (needs.person && !this.maskWaiting) {
            this.maskWaiting = true;
            this.maskAsked = now;
            this.vision.segment(sample).then((mask) => {
                this.maskWaiting = false;
                if (this.failed || !mask) return;
                if (mask.data.length !== mask.width * mask.height) {
                    this.fail(
                        new Error(
                            `a ${mask.width}×${mask.height} mask of ${mask.data.length} bytes`,
                        ),
                    );
                    return;
                }
                this.mask = mask;
            }, this.fail);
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
                if (!this.failed) this.onFace(face, performance.now());
            }, this.fail);
        }
    }

    private readonly fail = (error: unknown) => {
        if (this.failed) return;
        this.failed = true;
        this.onFail(error);
    };
}
