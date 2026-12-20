/**
 * Keeps the large regions of a mask: of the connected regions of set
 * pixels (`1`, touching by an edge), those at least `ratio` times the
 * largest. Stray patches a segmenter flips on and off go; a second person
 * stays. Returns a new mask, `1` where kept.
 *
 * @param mask - `1` for set pixels, row after row.
 * @param width - The mask's width (its height follows).
 * @param ratio - The smallest region kept, as a share of the largest.
 */
export function keepLargeRegions(
    mask: Uint8Array,
    width: number,
    ratio = 0.2,
): Uint8Array {
    const size = mask.length;
    const height = Math.floor(size / width);
    // Each pixel's region, 0 for unset ones; then each region's size.
    const region = new Int32Array(size);
    const sizes: number[] = [0];
    const stack = new Int32Array(size);
    for (let start = 0; start < size; start++) {
        if (!mask[start] || region[start]) continue;
        const id = sizes.length;
        let count = 0;
        let top = 0;
        stack[top++] = start;
        region[start] = id;
        // Without allocating: this runs on every pixel of every frame.
        const visit = (j: number) => {
            if (mask[j] && !region[j]) {
                region[j] = id;
                stack[top++] = j;
            }
        };
        while (top) {
            const i = stack[--top];
            count++;
            const x = i % width;
            if (x > 0) visit(i - 1);
            if (x < width - 1) visit(i + 1);
            if (i >= width) visit(i - width);
            if (i < (height - 1) * width) visit(i + width);
        }
        sizes.push(count);
    }
    let largest = 0;
    for (const n of sizes) if (n > largest) largest = n;
    const min = Math.max(1, largest * ratio);
    const kept = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
        if (region[i] && sizes[region[i]] >= min) kept[i] = 1;
    }
    return kept;
}

/**
 * The time a mask memory is given for, in ms (a frame at 30 a second):
 * over longer, it is raised to the power of how many such times passed.
 */
export const MASK_FRAME_MS = 33;

/** Checks in a row a cell must be stray to be removed. */
const REMOVE_AFTER = 2;
/** Checks in a row a removed cell must be kept to come back. */
const KEEP_AFTER = 5;
/** Checks in a row a cell must be background to be forgotten. */
const FORGET_AFTER = 3;

/**
 * Which cells of a mask to remove as stray patches, sticky over the checks
 * so a patch whose join to the person comes and goes doesn't switch on and
 * off with them: a cell is removed once stray `REMOVE_AFTER` checks in a
 * row, and comes back only once kept `KEEP_AFTER` checks in a row (about
 * half a second at a check every 100 ms). A cell background for
 * `FORGET_AFTER` checks is forgotten, so a person moving there later is
 * kept at once. Per cell of a small mask: cheap enough to run every check.
 */
export class StickyStray {
    private readonly background: Uint8Array;
    private readonly keptRun: Uint8Array;
    private readonly removed: Uint8Array;
    private readonly strayRun: Uint8Array;

    /** For masks of `size` cells. */
    constructor(readonly size: number) {
        this.background = new Uint8Array(size);
        this.keptRun = new Uint8Array(size);
        this.removed = new Uint8Array(size);
        this.strayRun = new Uint8Array(size);
    }

    /**
     * One check: the person's side (`1` set) and what `keepLargeRegions`
     * kept of it. Returns, per cell, `1` to remove.
     */
    update(side: Uint8Array, kept: Uint8Array): Uint8Array {
        const { background, keptRun, removed, strayRun } = this;
        const out = new Uint8Array(this.size);
        for (let i = 0; i < this.size; i++) {
            if (!side[i]) {
                keptRun[i] = 0;
                strayRun[i] = 0;
                if (++background[i] >= FORGET_AFTER) {
                    background[i] = FORGET_AFTER;
                    removed[i] = 0;
                }
                continue;
            }
            background[i] = 0;
            if (kept[i]) {
                strayRun[i] = 0;
                if (removed[i] && ++keptRun[i] >= KEEP_AFTER) {
                    removed[i] = 0;
                    keptRun[i] = 0;
                }
            } else {
                keptRun[i] = 0;
                if (!removed[i] && ++strayRun[i] >= REMOVE_AFTER) {
                    removed[i] = 1;
                    strayRun[i] = 0;
                }
            }
            out[i] = removed[i];
        }
        return out;
    }
}
