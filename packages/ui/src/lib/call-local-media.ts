import {
    deviceProblemOf,
    type IDeviceProblems,
} from '@busypeople/lib/chats/media-problem';
// Types only: the effects (and their models and images) are given by
// whoever applies them (`setProcessing`), never loaded from here, for the
// platforms without them (React Native) to bundle this.
import type {
    IVideoProcessing,
    VideoEffect,
    VideoEffectsProcessor,
} from '@busypeople/ui/lib/call-effects';

/** Builds the camera's effects (`VideoEffectsProcessor.create`). */
export type CreateVideoProcessor = (
    camera: MediaStreamTrack,
    processing: IVideoProcessing,
) => Promise<VideoEffectsProcessor>;

/** The devices to use: ids from `enumerateDevices`, none for the default. */
export interface ILocalDevices {
    camera?: string;
    microphone?: string;
}

// The camera in 720p when it can (else the nearest it has): the full
// simulcast layer, and the two below it, scale down from it.
const CAMERA_SIZE: MediaTrackConstraints = {
    frameRate: { ideal: 30 },
    height: { ideal: 720 },
    width: { ideal: 1280 },
};

// A device by id when given, else the default; a device gone (unplugged)
// falls back to the default.
async function capture(
    kind: 'audio' | 'video',
    deviceId?: string,
): Promise<MediaStreamTrack> {
    const constraints = (id?: string): MediaStreamConstraints =>
        kind === 'audio'
            ? { audio: id ? { deviceId: { exact: id } } : true }
            : {
                  video: {
                      ...CAMERA_SIZE,
                      ...(id ? { deviceId: { exact: id } } : {}),
                  },
              };
    let stream: MediaStream;
    try {
        stream = await navigator.mediaDevices.getUserMedia(
            constraints(deviceId),
        );
    } catch (err) {
        const name = (err as { name?: string } | null)?.name;
        if (
            !deviceId ||
            (name !== 'OverconstrainedError' && name !== 'NotFoundError')
        ) {
            throw err;
        }
        stream = await navigator.mediaDevices.getUserMedia(constraints());
    }
    return kind === 'audio'
        ? stream.getAudioTracks()[0]
        : stream.getVideoTracks()[0];
}

/**
 * This tab's microphone and camera in a call (or before it), as sent: the
 * `stream` holds the microphone and the camera, or the camera with its
 * background effect. Changing a device or the effect swaps a track of the
 * same stream, and tells `onTrack` (to send it instead).
 */
export class LocalMedia {
    /** A sent track changed (another device, an effect on or off). */
    onTrack?: (source: 'audio' | 'video', track: MediaStreamTrack) => void;
    /** The microphone and camera as sent, one stream throughout. */
    readonly stream = new MediaStream();

    /** The device ids in use (to show and remember them). */
    get devices(): ILocalDevices {
        return {
            camera: this.camera?.getSettings().deviceId,
            microphone: this.microphone?.getSettings().deviceId,
        };
    }
    private camera: MediaStreamTrack | null = null;
    /** Builds the effects, once given to `setProcessing`. */
    private createProcessor: CreateVideoProcessor | null = null;
    private microphone: MediaStreamTrack | null = null;

    private processing: IVideoProcessing = {
        background: null,
        centered: false,
    };

    private processor: null | VideoEffectsProcessor = null;

    private stopped = false;

    private constructor() {}

    /**
     * None yet: to start the camera or microphone later (`setCamera`,
     * `setMicrophone`), when neither could start at first. `onTrack`:
     * told of each track started.
     */
    static empty(onTrack?: LocalMedia['onTrack']): LocalMedia {
        const media = new LocalMedia();
        media.onTrack = onTrack;
        return media;
    }

    /**
     * The microphone, and the camera for a video call, each tried on its
     * own. Without one (refused, none, held by another app), the call
     * still hears and sees: `problems` says which one, and why.
     */
    static async open(
        video: boolean,
        devices: ILocalDevices,
    ): Promise<{
        media: LocalMedia | null;
        problems: IDeviceProblems;
    }> {
        if (!navigator.mediaDevices?.getUserMedia) {
            return {
                media: null,
                problems: {
                    camera: video ? 'missing' : null,
                    microphone: 'missing',
                },
            };
        }
        const media = new LocalMedia();
        const problems: IDeviceProblems = { camera: null, microphone: null };
        try {
            media.microphone = await capture('audio', devices.microphone);
            media.stream.addTrack(media.microphone);
        } catch (err) {
            problems.microphone = deviceProblemOf(err);
        }
        if (video) {
            try {
                media.camera = await capture('video', devices.camera);
                media.stream.addTrack(media.camera);
            } catch (err) {
                problems.camera = deviceProblemOf(err);
            }
        }
        if (!media.microphone && !media.camera) {
            return { media: null, problems };
        }
        return { media, problems };
    }

    /** Another camera (none: the default); its effect follows. */
    async setCamera(deviceId?: string) {
        const next = await capture('video', deviceId);
        if (this.stopped) {
            next.stop();
            return;
        }
        const previous = this.camera;
        next.enabled = previous?.enabled ?? true;
        this.camera = next;
        if (this.processor) {
            await this.processor.setInput(next);
        } else {
            this.swap(previous, next, 'video');
        }
        previous?.stop();
        // Started now (it couldn't before): its background and centering,
        // or the camera as it is when they can't run.
        if (!previous && !this.processor) {
            await this.setProcessing(this.processing).catch(() => undefined);
        }
    }

    /** Centering on or off, the background as it is. */
    setCentered(centered: boolean) {
        return this.setProcessing({ ...this.processing, centered });
    }

    /** The background only, centering as it is. */
    setEffect(background: null | VideoEffect) {
        return this.setProcessing({ ...this.processing, background });
    }

    /** Turns the microphone or camera off or on (sent as silence or black). */
    setEnabled(source: 'audio' | 'video', on: boolean) {
        if (source === 'audio') {
            if (this.microphone) this.microphone.enabled = on;
            return;
        }
        if (this.camera) this.camera.enabled = on;
        if (this.processor) this.processor.output.enabled = on;
    }

    /** Another microphone (none: the default); muted stays muted. */
    async setMicrophone(deviceId?: string) {
        const next = await capture('audio', deviceId);
        if (this.stopped) {
            next.stop();
            return;
        }
        const previous = this.microphone;
        next.enabled = previous?.enabled ?? true;
        this.microphone = next;
        this.swap(previous, next, 'audio');
        previous?.stop();
    }

    /**
     * Sets what is done to the camera (a background, centering), or nothing.
     * Rejects when it can't run in this browser, or no `create` was ever
     * given: the camera then stays as it is.
     *
     * @param create - Builds the effects; kept for the next times (another
     * camera).
     */
    async setProcessing(
        processing: IVideoProcessing,
        create?: CreateVideoProcessor,
    ) {
        if (create) this.createProcessor = create;
        const camera = this.camera;
        const needed = !!processing.background || processing.centered;
        if (!camera) {
            this.processing = processing;
            return;
        }
        if (!needed) {
            const processor = this.processor;
            this.processor = null;
            this.processing = processing;
            if (processor) {
                this.swap(processor.output, camera, 'video');
                processor.stop();
            }
            return;
        }
        if (this.processor) {
            await this.processor.setProcessing(processing);
            this.processing = processing;
            return;
        }
        if (!this.createProcessor) {
            throw new Error('no camera effects on this platform');
        }
        const processor = await this.createProcessor(camera, processing);
        if (this.stopped || this.camera !== camera) {
            processor.stop();
            return;
        }
        processor.output.enabled = camera.enabled;
        this.processor = processor;
        this.processing = processing;
        this.swap(camera, processor.output, 'video');
    }

    /** Stops the camera, the microphone and the effect. */
    stop() {
        this.stopped = true;
        this.processor?.stop();
        this.processor = null;
        this.camera?.stop();
        this.microphone?.stop();
    }

    private swap(
        previous: MediaStreamTrack | null,
        next: MediaStreamTrack,
        source: 'audio' | 'video',
    ) {
        if (previous) this.stream.removeTrack(previous);
        this.stream.addTrack(next);
        this.onTrack?.(source, next);
    }
}
