import {
    keepLargeRegions,
    MASK_FRAME_MS,
    StickyStray,
} from '@busypeople/lib/media/mask';

/**
 * How much of the previous mask stays in a new one 33 ms later (less when
 * later: raised to the power of how many 33 ms passed).
 */
const MASK_MEMORY = 0.6;
/** Stray patches are looked for at most this often, in milliseconds. */
const REGIONS_EVERY_MS = 100;
/** …on a copy of the mask this many times smaller. */
const REGIONS_SCALE = 4;

/**
 * A canvas to share between the segmenter and compositors. The segmenter
 * sets its size to its own small input's on every frame: ignored, as
 * giving it the frame's size back each time costs about 9 ms.
 */
export function createSharedCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    for (const side of ['width', 'height'] as const) {
        Object.defineProperty(canvas, side, {
            get: () => canvasSide(side).get!.call(canvas) as number,
            set: () => undefined,
        });
    }
    return canvas;
}

/** The browser's own `width` or `height` of canvases. */
const canvasSide = (side: 'height' | 'width') =>
    Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, side)!;

/** What is drawn behind the person. */
export type CompositorBackground =
    | { image: HTMLImageElement; kind: 'image' }
    | {
          kind: 'blur';
          /** The blur's standard deviation, in pixels of the frame. */
          radius: number;
      };

/** A texture drawn into. */
interface ITarget {
    framebuffer: WebGLFramebuffer;
    height: number;
    texture: WebGLTexture;
    width: number;
}

interface IProgram {
    program: WebGLProgram;
    uniforms: Map<string, WebGLUniformLocation>;
}

// One triangle over the whole target. Textures hold their first row on top
// (v = 0): only the canvas, drawn last, is turned over.
const VERTEX = `#version 300 es
uniform float uFlip;
out vec2 uv;
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    uv = vec2(p.x, mix(p.y, 1.0 - p.y, uFlip));
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
`;

// The mask so far (red), and which side each pixel is on (green). The new
// mask is how sure each pixel is background: the person is the rest.
// Changing side takes a clear change, in above 0.75, out below 0.25:
// unsure pixels (a chair's headrest) stay where they were.
// How much of the previous mask stays: uStill per 33 ms where the picture
// didn't change since the previous mask's frame (uLast), uMoving where it
// did, raised to uExponent (the time since, in 33 ms); none for the first.
// Never 0 after it: the hysteresis would go (flicker).
const SMOOTH = `${HEAD}
uniform sampler2D uMask;
uniform sampler2D uPrevious;
uniform sampler2D uFrame;
uniform sampler2D uLast;
uniform float uFirst;
uniform float uMotion;
uniform float uStill;
uniform float uMoving;
uniform float uExponent;
void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    float person = 1.0 - texelFetch(uMask, at, 0).r;
    vec2 previous = texelFetch(uPrevious, at, 0).rg;
    float moved = 1.0;
    if (uMotion > 0.5) {
        vec3 change = abs(texture(uFrame, uv).rgb - texelFetch(uLast, at, 0).rgb);
        moved = smoothstep(0.04, 0.12, max(change.r, max(change.g, change.b)));
    }
    float memory = uFirst > 0.5 ? 0.0
        : max(pow(mix(uStill, uMoving, moved), uExponent), 0.0001);
    float value = mix(person, previous.r, memory);
    float side = memory == 0.0 ? step(0.5, value)
        : value > 0.75 ? 1.0
        : value < 0.25 ? 0.0
        : previous.g;
    color = vec4(value, side, 0.0, 1.0);
}`;

/**
 * How much of the previous mask a new one keeps 33 ms later: one value, or
 * by motion, more where the picture is still (steady accessories, no
 * flicker), less where it moves (edges that follow). By motion needs the
 * mask's own frame held (`sample`'s `hold`).
 */
export type MaskMemory = number | { moving: number; still: number };

// The person's side, smaller: set where any of its pixels is.
const REGIONS = `${HEAD}
uniform sampler2D uState;
uniform int uScale;
void main() {
    ivec2 from = ivec2(gl_FragCoord.xy) * uScale;
    ivec2 last = textureSize(uState, 0) - 1;
    float side = 0.0;
    for (int y = 0; y < uScale; y++)
        for (int x = 0; x < uScale; x++)
            side = max(side, texelFetch(uState, min(from + ivec2(x, y), last), 0).g);
    color = vec4(side);
}`;

// How opaque the person is: a firm edge inside (feathered when drawn),
// nothing outside nor on stray patches.
const ALPHA = `${HEAD}
uniform sampler2D uState;
uniform sampler2D uStray;
void main() {
    vec2 state = texelFetch(uState, ivec2(gl_FragCoord.xy), 0).rg;
    float stray = step(0.01, texture(uStray, uv).r);
    color = vec4(smoothstep(0.1, 0.4, state.r) * step(0.5, state.g) * (1.0 - stray));
}`;

// The frame without the person, smaller, to blur: the colors count as much
// as they are background, so the person doesn't bleed around them; theirs
// a little, for a hole in the mask far from any background.
const CUT = `${HEAD}
uniform sampler2D uFrame;
uniform sampler2D uAlpha;
uniform vec2 uTexel;
void main() {
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 4; i++) {
        vec2 at = uv + uTexel * (vec2(i & 1, i >> 1) - 0.5) * 0.5;
        float background = max(0.1, 1.0 - texture(uAlpha, at).r);
        sum += vec4(texture(uFrame, at).rgb * background, background);
    }
    color = sum / 4.0;
}`;

// Half a Gaussian blur (across, then down), two pixels a sample.
const BLUR = `${HEAD}
uniform sampler2D uSource;
uniform vec2 uStep;
uniform float uSigma;
void main() {
    vec4 sum = texture(uSource, uv);
    float total = 1.0;
    float spread = 2.0 * uSigma * uSigma;
    for (float i = 1.0; i <= 3.0 * uSigma; i += 2.0) {
        float near = exp(-i * i / spread);
        float far = exp(-(i + 1.0) * (i + 1.0) / spread);
        float weight = near + far;
        vec2 offset = uStep * (i + far / weight);
        sum += (texture(uSource, uv + offset) + texture(uSource, uv - offset)) * weight;
        total += 2.0 * weight;
    }
    color = sum / total;
}`;

// The person over the background: an image (cropped to fill), or the
// blurred frame. The person's edge is feathered.
const COMPOSE = `${HEAD}
uniform sampler2D uFrame;
uniform sampler2D uAlpha;
uniform sampler2D uBackground;
uniform vec2 uCover;
uniform vec2 uFeather;
void main() {
    float alpha = 0.0;
    for (int y = -1; y <= 1; y++)
        for (int x = -1; x <= 1; x++)
            alpha += texture(uAlpha, uv + vec2(x, y) * uFeather).r
                * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0;
    vec4 behind = texture(uBackground, (uv - 0.5) * uCover + 0.5);
    vec3 background = behind.rgb / max(behind.a, 0.01);
    color = vec4(mix(background, texture(uFrame, uv).rgb, alpha), 1.0);
}`;

// The frame, smaller, for a platform's own vision (RGBA, as it comes).
// Four taps: a fairer copy than one when shrinking about three times.
const SAMPLE = `${HEAD}
uniform sampler2D uFrame;
uniform vec2 uTexel;
void main() {
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 4; i++)
        sum += texture(uFrame, uv + uTexel * (vec2(i & 1, i >> 1) - 0.5));
    color = sum / 4.0;
}`;

/**
 * Draws a person over a background, all on the GPU, in the WebGL context
 * of the segmenter that says where they are: its mask is never read back,
 * which would wait for the GPU on every frame. The result is on `canvas`,
 * to copy right after `draw` (the segmenter and other compositors share
 * that canvas).
 *
 * A platform that finds the person itself gives its masks as bytes
 * (`updateBytes`), from a small copy of the frame read back without
 * waiting for the GPU (`sample`, then `takeSample` once it's there). The
 * frame read back may be held (`sample`'s `hold`), to be drawn with its own
 * mask once it came (`drawHeld`) rather than the newest frame with an older
 * mask.
 */
export class CallCompositor {
    /** The GPU was reset: nothing can be drawn any more. */
    get lost(): boolean {
        return this.gl.isContextLost();
    }

    /** Whether a mask came: before, nobody can be told apart. */
    get ready(): boolean {
        return this.masked;
    }

    private alpha: ITarget | null = null;
    private background: null | WebGLTexture = null;
    private backgroundImage: HTMLImageElement | null = null;
    private blurs: [ITarget, ITarget] | null = null;
    // A mask given as bytes, uploaded here (`updateBytes`).
    private byteMask: null | WebGLTexture = null;
    // The newest frame. Not readonly: swapped with `held` when one is held.
    private frame: WebGLTexture;
    // `sample` sent this frame to the GPU already: `draw` uses it.
    private frameUploaded = false;
    private readonly gl: WebGL2RenderingContext;
    // The frame read back and held for its mask, and its size; or, when
    // none is held, a spare texture for the next.
    private held: WebGLTexture;
    private heldSize: null | { height: number; width: number } = null;
    // The previous mask's frame at the mask's size, for the motion; whether
    // it holds one yet.
    private last: ITarget | null = null;
    private lastFilled = false;
    // When the last mask came, for the smoothing.
    private lastMaskAt = 0;
    private masked = false;
    // The segmenter's mask may not be filterable: read as it is.
    private readonly nearest: WebGLSampler;
    private readonly programs: Record<
        'alpha' | 'blur' | 'compose' | 'cut' | 'regions' | 'sample' | 'smooth',
        IProgram
    >;
    private readAt = -Infinity;
    private readonly readBuffer: WebGLBuffer;
    // The small mask on its way from the GPU, and since when.
    private reading: null | WebGLSync = null;
    private regions: ITarget | null = null;
    private readonly sampleBuffer: WebGLBuffer;
    private sampling: null | WebGLSync = null;
    // The small copy of the frame: where it is drawn, the buffer it is read
    // into, and the fence that says it is there (one at a time).
    private small: ITarget | null = null;
    // The mask so far, and the one before: each drawn from the other.
    private states: [ITarget, ITarget] | null = null;
    // Which cells of the small copy are removed as stray, over the checks.
    private sticky: null | StickyStray = null;
    private stray: null | WebGLTexture = null;
    private readonly vertices: WebGLVertexArrayObject;

    /**
     * On a canvas from `createSharedCanvas`. Throws where WebGL 2 isn't
     * available.
     */
    constructor(readonly canvas: HTMLCanvasElement) {
        const gl = canvas.getContext('webgl2');
        if (!gl) throw new Error('WebGL 2 is not available');
        this.gl = gl;
        this.programs = {
            alpha: this.program(ALPHA),
            blur: this.program(BLUR),
            compose: this.program(COMPOSE),
            cut: this.program(CUT),
            regions: this.program(REGIONS),
            sample: this.program(SAMPLE),
            smooth: this.program(SMOOTH),
        };
        this.frame = this.texture();
        this.held = this.texture();
        this.vertices = gl.createVertexArray();
        this.readBuffer = gl.createBuffer();
        this.sampleBuffer = gl.createBuffer();
        this.nearest = gl.createSampler();
        gl.samplerParameteri(this.nearest, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.samplerParameteri(this.nearest, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }

    /** Frees what it holds on the GPU (the canvas is left as it is). */
    dispose() {
        const { gl } = this;
        for (const { program } of Object.values(this.programs)) {
            gl.deleteProgram(program);
        }
        this.freeMask();
        for (const target of this.blurs ?? []) this.free(target);
        this.blurs = null;
        gl.deleteTexture(this.frame);
        gl.deleteTexture(this.held);
        gl.deleteTexture(this.background);
        gl.deleteVertexArray(this.vertices);
        gl.deleteBuffer(this.readBuffer);
        gl.deleteTexture(this.byteMask);
        this.free(this.small);
        gl.deleteBuffer(this.sampleBuffer);
        gl.deleteSync(this.sampling);
        this.small = null;
        this.sampling = null;
        gl.deleteSampler(this.nearest);
    }

    /** Draws the person of `video` over the background, on `canvas`. */
    draw(
        video: TexImageSource,
        width: number,
        height: number,
        background: CompositorBackground,
    ) {
        if (!this.alpha) return;
        this.enter(() => {
            if (!this.frameUploaded) this.upload(this.frame, video);
            this.frameUploaded = false;
            this.compose(this.frame, width, height, background);
        });
    }

    /**
     * Draws the person of the frame held by `sample` over the background,
     * with the mask so far (its own, once it came), on `canvas`. Returns
     * whether there was one to draw.
     */
    drawHeld(background: CompositorBackground): boolean {
        const { heldSize } = this;
        if (!this.alpha || !heldSize) return false;
        this.enter(() =>
            this.compose(
                this.held,
                heldSize.width,
                heldSize.height,
                background,
            ),
        );
        return true;
    }

    /**
     * Finds the stray patches (small regions the segmenter flips on and
     * off), to leave out, in the last copy of the mask asked for, if it
     * came. Before the segmenter is given a frame: nothing to wait for then.
     */
    findStray() {
        const { gl, reading, regions } = this;
        if (!reading || !regions) return;
        if (gl.getSyncParameter(reading, gl.SYNC_STATUS) !== gl.SIGNALED) {
            return;
        }
        gl.deleteSync(reading);
        this.reading = null;
        const { height, width } = regions;
        const pixels = new Uint8Array(width * height * 4);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.readBuffer);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        const side = new Uint8Array(width * height);
        for (let i = 0; i < side.length; i++) side[i] = pixels[i * 4] ? 1 : 0;
        // Sticky: a patch whose join to the person comes and goes between
        // checks stays as it was, instead of switching with them.
        if (this.sticky?.size !== side.length) {
            this.sticky = new StickyStray(side.length);
        }
        const removed = this.sticky.update(side, keepLargeRegions(side, width));
        for (let i = 0; i < side.length; i++) {
            pixels[i * 4] = removed[i] ? 255 : 0;
        }
        this.enter(() => this.uploadStray(pixels, width, height));
    }

    /**
     * Sends the frame to the GPU (the next `draw` uses it), and asks for a
     * copy of it `width` by `height`, read back without waiting for the
     * GPU: `takeSample` gives it once there. Returns whether one was asked
     * for: not while another is on its way.
     *
     * @param hold - The frame's own size, to hold it for `drawHeld` (when
     * a copy is asked for): it stays held until the next one.
     */
    sample(
        video: TexImageSource,
        width: number,
        height: number,
        hold?: { height: number; width: number },
    ): boolean {
        const { gl } = this;
        const asking = !this.sampling;
        this.enter(() => {
            this.upload(this.frame, video);
            this.frameUploaded = true;
            if (!asking) return;
            if (this.small?.width !== width || this.small.height !== height) {
                this.free(this.small);
                this.small = this.target(width, height);
            }
            this.pass(this.programs.sample, this.small, width, height, {
                textures: { uFrame: this.frame },
                values: { uTexel: [1 / width / 2, 1 / height / 2] },
            });
            // Its first row is the frame's top (see VERTEX): read first.
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.sampleBuffer);
            gl.bufferData(
                gl.PIXEL_PACK_BUFFER,
                width * height * 4,
                gl.STREAM_READ,
            );
            gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
            this.sampling = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            gl.flush();
            if (hold) {
                // Kept as it is: the next frames go to the other texture.
                [this.frame, this.held] = [this.held, this.frame];
                this.heldSize = { height: hold.height, width: hold.width };
                this.frameUploaded = false;
            }
        });
        return asking;
    }

    /**
     * The copy `sample` asked for, once the GPU made it: RGBA, rows from
     * the top. Null while it is on its way, or when none was asked for.
     */
    takeSample(): null | { data: Uint8Array; height: number; width: number } {
        const { gl, sampling, small } = this;
        if (!sampling || !small) return null;
        if (gl.getSyncParameter(sampling, gl.SYNC_STATUS) !== gl.SIGNALED) {
            return null;
        }
        gl.deleteSync(sampling);
        this.sampling = null;
        const { height, width } = small;
        const data = new Uint8Array(width * height * 4);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.sampleBuffer);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        return { data, height, width };
    }

    /**
     * A new mask: how sure each pixel is background, as a texture of this
     * context (first row on top), blended with the previous ones: as much
     * as `memory` keeps 33 ms after the last (`MASK_MEMORY` by default; see
     * `MaskMemory`), less the later it comes. `at`: when it came, on
     * `performance.now()`'s clock (now by default).
     */
    update(
        mask: WebGLTexture,
        width: number,
        height: number,
        {
            at = performance.now(),
            memory = MASK_MEMORY,
        }: { at?: number; memory?: MaskMemory } = {},
    ) {
        const first = !this.masked;
        const exponent = Math.max(0, at - this.lastMaskAt) / MASK_FRAME_MS;
        this.lastMaskAt = at;
        // By motion: against the previous mask's frame, at the mask's size.
        const held = typeof memory === 'object' && this.heldSize !== null;
        const { moving, still } =
            typeof memory === 'object'
                ? memory
                : { moving: memory, still: memory };
        this.enter(() => {
            if (
                this.states?.[0].width !== width ||
                this.states[0].height !== height
            ) {
                this.freeMask();
                this.states = [
                    this.target(width, height),
                    this.target(width, height),
                ];
                this.alpha = this.target(width, height);
                this.regions = this.target(
                    Math.ceil(width / REGIONS_SCALE),
                    Math.ceil(height / REGIONS_SCALE),
                );
                this.stray = this.texture();
                this.uploadStray(new Uint8Array(4), 1, 1);
                this.last = this.target(width, height);
            }
            const [previous, next] = this.states;
            const motion = held && this.lastFilled;
            this.pass(this.programs.smooth, next, width, height, {
                raw: 'uMask',
                textures: {
                    uFrame: held ? this.held : mask,
                    uLast: this.last!.texture,
                    uMask: mask,
                    uPrevious: previous.texture,
                },
                values: {
                    uExponent: [exponent],
                    uFirst: [first ? 1 : 0],
                    uMotion: [motion ? 1 : 0],
                    // No frame to compare yet: as if it moved.
                    uMoving: [moving],
                    uStill: [motion ? still : moving],
                },
            });
            if (held) {
                // This frame, for the next mask's motion.
                this.pass(this.programs.sample, this.last, width, height, {
                    textures: { uFrame: this.held },
                    values: { uTexel: [0, 0] },
                });
                this.lastFilled = true;
            }
            this.states = [next, previous];
            this.masked = true;
            this.askRegions(next);
            this.pass(this.programs.alpha, this.alpha, width, height, {
                textures: { uState: next.texture, uStray: this.stray! },
            });
        });
    }

    /**
     * A new mask as bytes, as a platform gives it: one a pixel, how sure it
     * is background (255: sure), rows from the top. Uploaded, then as
     * `update`.
     */
    updateBytes(
        mask: Uint8Array,
        width: number,
        height: number,
        options?: { at?: number; memory?: MaskMemory },
    ) {
        const { gl } = this;
        this.enter(() => {
            this.byteMask ??= this.texture();
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.byteMask);
            // Rows of any width: one byte a pixel.
            gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
            gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                gl.R8,
                width,
                height,
                0,
                gl.RED,
                gl.UNSIGNED_BYTE,
                mask,
            );
            gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        });
        this.update(this.byteMask!, width, height, options);
    }

    /**
     * Asks for a small copy of the mask, now and then, to find the stray
     * patches in (see `findStray`).
     */
    private askRegions(state: ITarget) {
        const { gl, regions } = this;
        const now = performance.now();
        if (!regions || this.reading || now - this.readAt < REGIONS_EVERY_MS) {
            return;
        }
        this.readAt = now;
        const { height, width } = regions;
        this.pass(this.programs.regions, regions, width, height, {
            integers: { uScale: REGIONS_SCALE },
            textures: { uState: state.texture },
        });
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.readBuffer);
        gl.bufferData(gl.PIXEL_PACK_BUFFER, width * height * 4, gl.STREAM_READ);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        this.reading = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
    }

    /** The frame without the person, blurred. */
    private blur(
        frame: WebGLTexture,
        width: number,
        height: number,
        radius: number,
        alpha: ITarget,
    ): WebGLTexture {
        // A blur needs no detail: the stronger, the smaller.
        const scale = radius > 16 ? 4 : 2;
        const w = Math.max(1, Math.round(width / scale));
        const h = Math.max(1, Math.round(height / scale));
        if (this.blurs?.[0].width !== w || this.blurs[0].height !== h) {
            for (const target of this.blurs ?? []) this.free(target);
            this.blurs = [this.target(w, h), this.target(w, h)];
        }
        const [one, two] = this.blurs;
        this.pass(this.programs.cut, one, w, h, {
            textures: { uAlpha: alpha.texture, uFrame: frame },
            values: { uTexel: [1 / w, 1 / h] },
        });
        const uSigma = [Math.max(1, radius / scale)];
        this.pass(this.programs.blur, two, w, h, {
            textures: { uSource: one.texture },
            values: { uSigma, uStep: [1 / w, 0] },
        });
        this.pass(this.programs.blur, one, w, h, {
            textures: { uSource: two.texture },
            values: { uSigma, uStep: [0, 1 / h] },
        });
        return one.texture;
    }

    // The person of `frame` over the background, on the canvas.
    private compose(
        frame: WebGLTexture,
        width: number,
        height: number,
        background: CompositorBackground,
    ) {
        const { alpha, canvas } = this;
        if (!alpha) return;
        if (canvas.width !== width || canvas.height !== height) {
            canvasSide('width').set!.call(canvas, width);
            canvasSide('height').set!.call(canvas, height);
        }
        {
            let behind: WebGLTexture;
            let cover = [1, 1];
            if (background.kind === 'image') {
                const { image } = background;
                behind = this.imageTexture(image);
                // Cropped to fill, like `cover`.
                const ratio =
                    width / height / (image.naturalWidth / image.naturalHeight);
                cover = ratio > 1 ? [1, 1 / ratio] : [ratio, 1];
            } else {
                behind = this.blur(
                    frame,
                    width,
                    height,
                    background.radius,
                    alpha,
                );
            }
            const feather = Math.max(1, height / 360);
            this.pass(this.programs.compose, null, width, height, {
                textures: {
                    uAlpha: alpha.texture,
                    uBackground: behind,
                    uFrame: frame,
                },
                values: {
                    uCover: cover,
                    uFeather: [feather / width, feather / height],
                    uFlip: [1],
                },
            });
        }
    }

    /**
     * Runs drawing code with the context's state as it needs it, and puts
     * back what the segmenter, which shares it, relies on.
     */
    private enter(run: () => void) {
        const { gl } = this;
        // These two are known to the page: others would wait for the GPU.
        const flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean;
        const premultiply = gl.getParameter(
            gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,
        ) as boolean;
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.disable(gl.BLEND);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.SCISSOR_TEST);
        gl.bindVertexArray(this.vertices);
        try {
            run();
        } finally {
            gl.bindVertexArray(null);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.useProgram(null);
            for (let unit = 3; unit >= 0; unit--) {
                gl.activeTexture(gl.TEXTURE0 + unit);
                gl.bindTexture(gl.TEXTURE_2D, null);
                gl.bindSampler(unit, null);
            }
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
        }
    }

    private free(target: ITarget | null) {
        if (!target) return;
        this.gl.deleteFramebuffer(target.framebuffer);
        this.gl.deleteTexture(target.texture);
    }

    private freeMask() {
        const { gl } = this;
        for (const target of this.states ?? []) this.free(target);
        this.free(this.alpha);
        this.free(this.regions);
        this.free(this.last);
        gl.deleteTexture(this.stray);
        gl.deleteSync(this.reading);
        this.states = null;
        this.alpha = null;
        this.regions = null;
        this.last = null;
        this.lastFilled = false;
        this.sticky = null;
        this.stray = null;
        this.reading = null;
        this.masked = false;
    }

    /** The background image, sent to the GPU once. */
    private imageTexture(image: HTMLImageElement): WebGLTexture {
        this.background ??= this.texture();
        if (this.backgroundImage !== image) {
            this.upload(this.background, image);
            this.backgroundImage = image;
        }
        return this.background;
    }

    /** Draws a program over a target (none: the canvas). */
    private pass(
        { program, uniforms }: IProgram,
        target: ITarget | null,
        width: number,
        height: number,
        {
            integers = {},
            raw,
            textures,
            values = {},
        }: {
            integers?: Record<string, number>;
            /** The texture read without filtering. */
            raw?: string;
            textures: Record<string, WebGLTexture>;
            values?: Record<string, number[]>;
        },
    ) {
        const { gl } = this;
        gl.bindFramebuffer(gl.FRAMEBUFFER, target?.framebuffer ?? null);
        gl.viewport(0, 0, width, height);
        gl.useProgram(program);
        const at = (name: string) => uniforms.get(name) ?? null;
        // Kept by the program from one use to the next.
        gl.uniform1f(at('uFlip'), 0);
        Object.entries(textures).forEach(([name, texture], unit) => {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.bindSampler(unit, name === raw ? this.nearest : null);
            gl.uniform1i(at(name), unit);
        });
        for (const [name, value] of Object.entries(integers)) {
            gl.uniform1i(at(name), value);
        }
        for (const [name, value] of Object.entries(values)) {
            if (value.length === 1) gl.uniform1f(at(name), value[0]);
            else gl.uniform2f(at(name), value[0], value[1]);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    private program(fragment: string): IProgram {
        const { gl } = this;
        const program = gl.createProgram();
        for (const [type, source] of [
            [gl.VERTEX_SHADER, VERTEX],
            [gl.FRAGMENT_SHADER, fragment],
        ] as const) {
            const shader = gl.createShader(type)!;
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
            gl.deleteShader(shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            throw new Error(
                `the effects could not be compiled: ${gl.getProgramInfoLog(program) ?? ''}`,
            );
        }
        const uniforms = new Map<string, WebGLUniformLocation>();
        const count = gl.getProgramParameter(
            program,
            gl.ACTIVE_UNIFORMS,
        ) as number;
        for (let i = 0; i < count; i++) {
            const name = gl.getActiveUniform(program, i)!.name;
            uniforms.set(name, gl.getUniformLocation(program, name)!);
        }
        return { program, uniforms };
    }

    private target(width: number, height: number): ITarget {
        const { gl } = this;
        const texture = this.texture();
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
        const framebuffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            texture,
            0,
        );
        return { framebuffer, height, texture, width };
    }

    /** A texture, smooth when stretched; left bound. */
    private texture(): WebGLTexture {
        const { gl } = this;
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        for (const [name, value] of [
            [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
            [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
            [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
            [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        ]) {
            gl.texParameteri(gl.TEXTURE_2D, name, value);
        }
        return texture;
    }

    private upload(texture: WebGLTexture, source: TexImageSource) {
        const { gl } = this;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            source,
        );
    }

    private uploadStray(stray: Uint8Array, width: number, height: number) {
        const { gl } = this;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.stray);
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            width,
            height,
            0,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            stray,
        );
    }
}
